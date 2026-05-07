// ServiceAccountManager.js
import { VertexAI } from '@google-cloud/vertexai';
import { readFile } from 'fs/promises';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

class ServiceAccountManager {
    constructor() {
        this.accounts = [];
        this.accountStatus = new Map(); // Map to track usage status
        this.initialized = false;
    }
    
    /**
     * Initialize service accounts from config directory
     * @returns {Promise<boolean>} Success status
     */
    async initialize() {
        try {
            console.log('Initializing service accounts...');
            
            // Load accounts configuration with absolute path
            const accountsConfigPath = path.resolve(path.join(__dirname, 'config', 'accounts.json'));
            console.log('Loading accounts configuration from:', accountsConfigPath);
            
            // Check if file exists before trying to read it
            if (!fs.existsSync(accountsConfigPath)) {
                console.error(`Accounts configuration file not found at: ${accountsConfigPath}`);
                throw new Error('Accounts configuration file not found');
            }
            
            const files = await readFile(accountsConfigPath, 'utf8');
            const accountsConfig = JSON.parse(files);
            
            if (!accountsConfig || !Array.isArray(accountsConfig.accounts)) {
                throw new Error('Invalid accounts configuration');
            }
            
            console.log(`Found ${accountsConfig.accounts.length} account(s) in configuration`);
            
            // Load each account
            for (const account of accountsConfig.accounts) {
                if (!account.id || !account.file || !account.name) {
                    console.warn('Skipping invalid account config:', account);
                    continue;
                }
                
                try {
                    // Load credentials from file with absolute path
                    const credentialsPath = path.resolve(path.join(__dirname, 'config', account.file));
                    console.log(`Loading credentials for ${account.id} from:`, credentialsPath);
                    
                    // Check if file exists before trying to read it
                    if (!fs.existsSync(credentialsPath)) {
                        console.error(`Credentials file not found at: ${credentialsPath}`);
                        continue; // Skip this account
                    }
                    
                    const credentialsFile = await readFile(credentialsPath, 'utf8');
                    const credentials = JSON.parse(credentialsFile);
                    
                    console.log(`Successfully loaded credentials for project: ${credentials.project_id}`);
                    
                    // Initialize Vertex AI instance
                    const vertexAI = new VertexAI({
                        project: credentials.project_id,
                        location: 'us-central1',
                        googleAuthOptions: {
                            credentials: credentials
                        }
                    });
                    
                    // Initialize generative model
                    const generativeModel = vertexAI.preview.getGenerativeModel({
                        model: 'gemini-2.5-flash-lite',
                        generationConfig: {
                            'maxOutputTokens': 8192,
                            'temperature': 0.7,
                            'topP': 0.8,
                        },
                        safetySettings: [
                            {
                                'category': 'HARM_CATEGORY_HATE_SPEECH',
                                'threshold': 'BLOCK_NONE',
                            },
                            {
                                'category': 'HARM_CATEGORY_DANGEROUS_CONTENT',
                                'threshold': 'BLOCK_NONE',
                            },
                            {
                                'category': 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
                                'threshold': 'BLOCK_NONE',
                            },
                            {
                                'category': 'HARM_CATEGORY_HARASSMENT',
                                'threshold': 'BLOCK_NONE',
                            }
                        ],
                    });
                    
                    // Add to accounts list
                    this.accounts.push({
                        id: account.id,
                        name: account.name,
                        projectId: credentials.project_id,
                        vertexAI,
                        generativeModel,
                        credentials
                    });
                    
                    // Initialize status as available
                    this.accountStatus.set(account.id, {
                        inUse: false,
                        lastUsed: null,
                        currentUser: null,
                        sessionId: null
                    });
                    
                    console.log(`Successfully initialized service account: ${account.name} (${credentials.project_id})`);
                } catch (error) {
                    console.error(`Failed to load service account ${account.id}:`, error);
                }
            }
            
            console.log(`Initialized ${this.accounts.length} service accounts`);
            this.initialized = this.accounts.length > 0;
            return this.initialized;
        } catch (error) {
            console.error('Error initializing service accounts:', error);
            return false;
        }
    }
    
        /**
     * Get all accounts with their status
     * @returns {Array} List of accounts with status
     */
    getAccountsStatus() {
        return this.accounts.map(account => ({
            id: account.id,
            name: account.name,
            projectId: account.projectId,
            status: { inUse: false } // Always show as not in use
        }));
    }


        /**
     * Create temporary credentials file for an API request
     * @param {string} accountId - Account ID to use
     * @returns {Promise<boolean>} Success status
     */
    async setupTemporaryCredentials(accountId) {
        try {
            const account = this.getAccount(accountId);
            if (!account) {
                console.error(`Account ${accountId} not found`);
                return false;
            }
            
            // Create config directory if it doesn't exist
            const configDir = path.join(__dirname, 'config');
            if (!fs.existsSync(configDir)) {
                fs.mkdirSync(configDir, { recursive: true });
            }
            
            // Write the credentials to the default path
            const credentialsPath = path.join(configDir, 'google-credentials.json');
            fs.writeFileSync(credentialsPath, JSON.stringify(account.credentials, null, 2));
            
            console.log(`Created temporary credentials file for account ${accountId}`);
            return true;
        } catch (error) {
            console.error(`Failed to create temporary credentials file for ${accountId}:`, error);
            return false;
        }
    }

    
    /**
     * Get a specific account by ID
     * @param {string} accountId - Account ID
     * @returns {Object|null} Account object or null if not found
     */
    getAccount(accountId) {
        return this.accounts.find(account => account.id === accountId) || null;
    }
    
    /**
     * Acquire usage of a service account
     * @param {string} accountId - Account ID
     * @param {string} sessionId - Unique session ID for the user
     * @returns {boolean} Success status
     */
    acquireAccount(accountId, sessionId) {
        if (!this.initialized) {
            console.error('Service account manager not initialized');
            return false;
        }
        
        // Check if account exists
        const account = this.getAccount(accountId);
        if (!account) {
            console.error(`Account ${accountId} not found`);
            return false;
        }
        
        // Track usage for logging purposes, but don't restrict access
        this.accountStatus.set(accountId, {
            inUse: false, // Always set to false to allow everyone to use it
            lastUsed: new Date(),
            currentUser: sessionId,
            sessionId
        });
        
        console.log(`Account ${accountId} accessed by session ${sessionId}`);
        return true;
    }
    
        /**
     * Release a service account
     * @param {string} accountId - Account ID
     * @param {string} sessionId - Session ID that acquired the account
     * @returns {boolean} Success status
     */
    releaseAccount(accountId, sessionId) {
        if (!this.initialized) {
            console.error('Service account manager not initialized');
            return false;
        }
        
        // Check if account exists
        const status = this.accountStatus.get(accountId);
        if (!status) {
            console.error(`Account ${accountId} not found`);
            return false;
        }
        
        // No need to check session ID, just update the timestamp
        this.accountStatus.set(accountId, {
            inUse: false,
            lastUsed: new Date(),
            currentUser: null,
            sessionId: null
        });
        
        console.log(`Account ${accountId} released by session ${sessionId}`);
        return true;
    }

    /**
     * Force release all accounts (for admin use)
     * @returns {number} Number of accounts released
     */
    forceReleaseAllAccounts() {
        let count = 0;
        this.accounts.forEach(account => {
            this.accountStatus.set(account.id, {
                inUse: false,
                lastUsed: new Date(),
                currentUser: null,
                sessionId: null
            });
            count++;
        });
        console.log(`Force-released ${count} accounts`);
        return count;
    }


    /**
     * Generate a token for a session
     * @returns {string} Session token
     */
    generateSessionToken() {
        return 'session_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    }
    
    /**
     * Check if service account manager is initialized
     * @returns {boolean} Initialization status
     */
    isInitialized() {
        return this.initialized;
    }
}

// Singleton instance
const instance = new ServiceAccountManager();
export default instance;
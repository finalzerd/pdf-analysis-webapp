/**
 * Service Account Selector Component
 * Manages the UI for service account selection and status display
 */
export class ServiceAccountSelector {
    constructor() {
        this.accounts = [];
        this.selectedAccountId = null;
        this.sessionId = null;
        this.containerElement = null;
        
        // Try to load session ID from local storage
        this.sessionId = localStorage.getItem('sessionId');
        
        // Initialize UI when DOM is ready
        this.initialize();
    }
    
    /**
     * Initialize the component and fetch accounts
     */
    async initialize() {
        // Create container element
        this.createUI();
        
        // Fetch accounts
        try {
            await this.fetchAccounts();
            
            // Auto select an account if none selected
            if (!this.selectedAccountId && this.accounts.length > 0) {
                const availableAccount = this.accounts.find(acc => !acc.status.inUse);
                if (availableAccount) {
                    this.selectAccount(availableAccount.id);
                }
            }
        } catch (error) {
            console.error('Failed to initialize service account selector:', error);
            this.showError('Failed to load service accounts');
        }
        
        // Start periodic refresh
        this.startStatusRefresh();
    }
    
    /**
     * Create the UI elements
     */
    createUI() {
        // Create container
        const container = document.createElement('div');
        container.className = 'service-account-selector';
        container.innerHTML = `
            <div class="account-selector-header">
                <h3>Select Service Account</h3>
                <button class="refresh-button" title="Refresh account status">
                    <span class="refresh-icon">↻</span>
                </button>
            </div>
            <div class="account-list"></div>
            <div class="account-error" style="display: none;"></div>
        `;
        
        // Add styles
        this.addStyles();
        
        // Find the main container to add this before the mode selection
        const modeSelection = document.getElementById('modeSelection');
        if (modeSelection && modeSelection.parentNode) {
            modeSelection.parentNode.insertBefore(container, modeSelection);
            this.containerElement = container;
            
            // Add event listener for refresh button
            const refreshButton = container.querySelector('.refresh-button');
            if (refreshButton) {
                refreshButton.addEventListener('click', () => this.fetchAccounts());
            }
        } else {
            console.error('Could not find mode selection container');
        }
    }
    
    /**
     * Add component styles
     */
    addStyles() {
        if (document.getElementById('service-account-selector-styles')) {
            return;
        }
        
        const style = document.createElement('style');
        style.id = 'service-account-selector-styles';
        style.textContent = `
            .service-account-selector {
                background: white;
                border-radius: 8px;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
                padding: 20px;
                margin-bottom: 20px;
            }
            
            .account-selector-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 15px;
            }
            
            .account-selector-header h3 {
                margin: 0;
                font-size: 18px;
                color: #333;
            }
            
            .refresh-button {
                background: none;
                border: none;
                width: 32px;
                height: 32px;
                border-radius: 50%;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: background-color 0.3s;
            }
            
            .refresh-button:hover {
                background-color: #f0f0f0;
            }
            
            .refresh-icon {
                font-size: 18px;
                color: #666;
            }
            
            .refresh-button.refreshing .refresh-icon {
                animation: spin 1s linear infinite;
            }
            
            @keyframes spin {
                100% { transform: rotate(360deg); }
            }
            
            .account-list {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
                gap: 15px;
            }
            
            .account-item {
                border: 1px solid #ddd;
                border-radius: 8px;
                padding: 15px;
                cursor: pointer;
                transition: all 0.3s;
                position: relative;
            }
            
            .account-item:hover {
                box-shadow: 0 3px 6px rgba(0,0,0,0.1);
            }
            
            .account-item.selected {
                border-color: #2196f3;
                background-color: #e3f2fd;
            }
            
            .account-item.disabled {
                opacity: 0.7;
                cursor: not-allowed;
            }
            
            .account-name {
                font-weight: 600;
                margin-bottom: 5px;
                font-size: 16px;
            }
            
            .account-id {
                font-size: 12px;
                color: #666;
                margin-bottom: 8px;
            }
            
            .account-status {
                display: flex;
                align-items: center;
                font-size: 13px;
            }
            
            .status-indicator {
                width: 10px;
                height: 10px;
                border-radius: 50%;
                margin-right: 5px;
            }
            
            .status-available {
                background-color: #4caf50;
            }
            
            .status-busy {
                background-color: #f44336;
            }
            
            .account-error {
                margin-top: 15px;
                color: #f44336;
                padding: 10px;
                background-color: #ffebee;
                border-radius: 4px;
                font-size: 14px;
            }
        `;
        
        document.head.appendChild(style);
    }
    
    /**
     * Fetch service accounts and their status
     */
    async fetchAccounts() {
        try {
            this.setRefreshing(true);
            
            const response = await fetch('/service-accounts');
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch accounts');
            }
            
            this.accounts = data.accounts;
            this.renderAccounts();
            
            // Update session ID from response headers if present
            const sessionId = response.headers.get('X-Session-Id');
            if (sessionId) {
                this.sessionId = sessionId;
                localStorage.setItem('sessionId', sessionId);
            }
            
            return true;
        } catch (error) {
            console.error('Error fetching service accounts:', error);
            this.showError(error.message);
            return false;
        } finally {
            this.setRefreshing(false);
        }
    }
    
    /**
     * Render account items in the UI
     */
    renderAccounts() {
        const accountList = this.containerElement?.querySelector('.account-list');
        if (!accountList) return;
        
        // Clear existing items
        accountList.innerHTML = '';
        
        if (this.accounts.length === 0) {
            accountList.innerHTML = '<div class="no-accounts">No service accounts available</div>';
            return;
        }
        
        // Create account items
        this.accounts.forEach(account => {
            const accountItem = document.createElement('div');
            accountItem.className = `account-item ${account.status.inUse ? 'disabled' : ''}`;
            
            // Add selected class if this account is selected
            if (this.selectedAccountId === account.id) {
                accountItem.classList.add('selected');
            }
            
            accountItem.innerHTML = `
                <div class="account-name">${account.name}</div>
                <div class="account-id">${account.projectId}</div>
                <div class="account-status">
                    <span class="status-indicator ${account.status.inUse ? 'status-busy' : 'status-available'}"></span>
                    ${account.status.inUse ? 'In Use' : 'Available'}
                </div>
            `;
            
            // Add click handler for available accounts
            if (!account.status.inUse || 
                (account.status.inUse && account.status.sessionId === this.sessionId)) {
                accountItem.addEventListener('click', () => this.selectAccount(account.id));
            }
            
            accountList.appendChild(accountItem);
        });
    }
    
    /**
     * Select an account and acquire it via API
     * @param {string} accountId - Account ID to select
     */
    async selectAccount(accountId) {
        try {
            // Check if already selected
            if (this.selectedAccountId === accountId) {
                return true;
            }
            
            // Attempt to acquire the account
            const response = await fetch('/acquire-account', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Session-Id': this.sessionId
                },
                body: JSON.stringify({ accountId })
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Failed to acquire account');
            }
            
            // Update session ID if provided
            if (data.sessionId) {
                this.sessionId = data.sessionId;
                localStorage.setItem('sessionId', data.sessionId);
            }
            
            // Update selected account
            this.selectedAccountId = accountId;
            
            // Store selected account in session storage
            sessionStorage.setItem('selectedAccountId', accountId);
            
            // Update UI
            this.hideError();
            await this.fetchAccounts();
            
            // Dispatch event for other components
            document.dispatchEvent(new CustomEvent('accountSelected', {
                detail: { accountId }
            }));
            
            return true;
        } catch (error) {
            console.error('Error selecting account:', error);
            this.showError(`Failed to select account: ${error.message}`);
            return false;
        }
    }
    
    /**
     * Set refreshing state (UI indicator)
     * @param {boolean} isRefreshing - Whether refresh is in progress
     */
    setRefreshing(isRefreshing) {
        const refreshButton = this.containerElement?.querySelector('.refresh-button');
        if (refreshButton) {
            if (isRefreshing) {
                refreshButton.classList.add('refreshing');
                refreshButton.disabled = true;
            } else {
                refreshButton.classList.remove('refreshing');
                refreshButton.disabled = false;
            }
        }
    }
    
    /**
     * Show error message
     * @param {string} message - Error message to display
     */
    showError(message) {
        const errorElement = this.containerElement?.querySelector('.account-error');
        if (errorElement) {
            errorElement.textContent = message;
            errorElement.style.display = 'block';
        }
    }
    
    /**
     * Hide error message
     */
    hideError() {
        const errorElement = this.containerElement?.querySelector('.account-error');
        if (errorElement) {
            errorElement.style.display = 'none';
        }
    }
    
    /**
     * Start periodic status refresh
     */
    startStatusRefresh() {
        // Refresh account status every 30 seconds
        setInterval(() => this.fetchAccounts(), 30000);
    }
    
    /**
     * Get the current selected account ID
     * @returns {string|null} Selected account ID
     */
    getSelectedAccountId() {
        return this.selectedAccountId;
    }
    
    /**
     * Get the current session ID
     * @returns {string|null} Session ID
     */
    getSessionId() {
        return this.sessionId;
    }
}
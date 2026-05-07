import { FileUploader } from '/modules/FileUploader.js';
import { UIController } from '/modules/UIController.js';
import { EventHandler } from '/modules/EventHandler.js';
import { ApiService } from '/modules/ApiService.js';
import { ServiceAccountSelector } from '/modules/ServiceAccountSelector.js';

// Configuration
const CONFIG = {
    maxFileSize: 100 * 1024 * 1024, // 100MB
    maxTotalFiles: 10,
    allowedFileType: 'application/pdf'
};

// Initialize application
function initializeApp() {
    try {
        console.log('Initializing application...');
        
        // Initialize Service Account Selector first
        const serviceAccountSelector = new ServiceAccountSelector();
        console.log('Service Account Selector initialized');
        
        // Create instances
        const uiController = new UIController();
        console.log('UI Controller initialized');

        const fileUploader = new FileUploader({
            maxFileSize: CONFIG.maxFileSize,
            maxTotalFiles: CONFIG.maxTotalFiles,
            allowedFileType: CONFIG.allowedFileType,
            onError: (error) => uiController.showError(error.message),
            onProgress: (progress) => uiController.updateProgress(progress)
        });
        console.log('File Uploader initialized');

        const apiService = new ApiService();
        console.log('API Service initialized');

        const eventHandler = new EventHandler(uiController, fileUploader, apiService);
        console.log('Event Handler initialized');

        // Register cleanup handler for page unload events
        window.addEventListener('beforeunload', () => {
            // Try to release any acquired service account
            const accountId = sessionStorage.getItem('selectedAccountId');
            if (accountId) {
                // Use fetch with keepalive to ensure the request is sent even during page unload
                fetch('/release-account', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Session-Id': localStorage.getItem('sessionId'),
                        'X-Account-Id': accountId
                    },
                    body: JSON.stringify({ accountId }),
                    keepalive: true
                }).catch(err => console.error('Error releasing account during page unload:', err));
            }
        });

    } catch (error) {
        console.error('Error initializing application:', error);
    }
}

// Start the application when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeApp);
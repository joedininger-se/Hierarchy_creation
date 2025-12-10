/**
 * Hierarchy Builder - Onboarding Manager
 * 2-step wizard that overlays on the table:
 * Step 1: Define Levels
 * Step 2: Instructions for pasting into table
 */

const OnboardingManager = (function() {
    // ============================================
    // State
    // ============================================
    
    let currentStep = 1;
    let tempLevels = [];
    
    // ============================================
    // Show/Hide Onboarding
    // ============================================
    
    function show() {
        const overlay = document.getElementById('onboarding-overlay');
        overlay.style.display = 'flex';
        
        // Initialize with one empty level
        tempLevels = [{ id: generateTempId(), name: '' }];
        renderLevels();
        goToStep(1);
        
        // Focus first input
        setTimeout(() => {
            const firstInput = document.querySelector('#onboarding-levels .level-name-input');
            if (firstInput) firstInput.focus();
        }, 100);
    }
    
    function hide() {
        const overlay = document.getElementById('onboarding-overlay');
        overlay.style.display = 'none';
        currentStep = 1;
        tempLevels = [];
    }
    
    // ============================================
    // Step Navigation
    // ============================================
    
    function goToStep(step) {
        currentStep = step;
        
        // Update step indicators
        document.querySelectorAll('.onboarding-overlay .step').forEach(s => {
            const stepNum = parseInt(s.dataset.step);
            s.classList.remove('active', 'completed');
            
            if (stepNum < currentStep) {
                s.classList.add('completed');
            } else if (stepNum === currentStep) {
                s.classList.add('active');
            }
        });
        
        // Show/hide step content
        document.querySelectorAll('.onboarding-overlay .onboarding-step').forEach(s => {
            const stepNum = parseInt(s.dataset.step);
            s.style.display = stepNum === currentStep ? 'block' : 'none';
        });
    }
    
    function nextStep() {
        if (currentStep === 1) {
            // Validate and save levels
            collectLevels();
            if (tempLevels.length === 0) {
                showToast('Please add at least one level', 'warning');
                return;
            }
            
            // Save levels to AppState
            AppState.levels = tempLevels.map((l, i) => ({
                id: 'id_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9) + i,
                name: l.name,
                order: i
            }));
            saveToStorage();
            
            // Show the table now
            renderAll();
            
            // Move to step 2
            goToStep(2);
        }
    }
    
    function prevStep() {
        if (currentStep > 1) {
            goToStep(currentStep - 1);
        }
    }
    
    function finishOnboarding() {
        setOnboardingComplete();
        hide();
        showToast('Setup complete! You can now paste data from Excel.', 'success');
    }
    
    function skipOnboarding() {
        // If we have levels already, just hide
        if (AppState.levels.length > 0) {
            setOnboardingComplete();
            hide();
        } else {
            // Ask to at least set up levels
            showToast('Please set up at least one hierarchy level', 'warning');
        }
    }
    
    // ============================================
    // Level Management
    // ============================================
    
    function generateTempId() {
        return 'temp_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
    }
    
    function renderLevels() {
        const container = document.getElementById('onboarding-levels');
        container.innerHTML = '';
        
        tempLevels.forEach((level, index) => {
            const item = document.createElement('div');
            item.className = 'level-item';
            item.dataset.index = index;
            
            const canRemove = tempLevels.length > 1;
            
            item.innerHTML = `
                <span class="level-number">${index + 1}</span>
                <input type="text" class="level-name-input" 
                       value="${escapeHtml(level.name)}" 
                       placeholder="Level name (e.g., ${getPlaceholder(index)})">
                <button class="btn-icon btn-remove-level" title="Remove Level" ${canRemove ? '' : 'disabled'}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            `;
            
            container.appendChild(item);
        });
    }
    
    function getPlaceholder(index) {
        const examples = ['Region', 'Country', 'State', 'City', 'District'];
        return examples[index] || `Level ${index + 1}`;
    }
    
    function addLevel() {
        tempLevels.push({ id: generateTempId(), name: '' });
        renderLevels();
        
        // Focus the new input
        const inputs = document.querySelectorAll('#onboarding-levels .level-name-input');
        if (inputs.length > 0) {
            inputs[inputs.length - 1].focus();
        }
    }
    
    function removeLevel(index) {
        if (tempLevels.length <= 1) return;
        tempLevels.splice(index, 1);
        renderLevels();
    }
    
    function collectLevels() {
        const inputs = document.querySelectorAll('#onboarding-levels .level-name-input');
        tempLevels = [];
        
        inputs.forEach((input, index) => {
            const name = input.value.trim();
            if (name) {
                tempLevels.push({ id: generateTempId(), name: name });
            }
        });
    }
    
    // ============================================
    // Event Handlers
    // ============================================
    
    function setupEventListeners() {
        // Check if onboarding elements exist (they may not in the new design)
        const btnNext = document.getElementById('btn-next-step');
        const btnPrev = document.getElementById('btn-prev-step');
        const btnFinish = document.getElementById('btn-finish-onboarding');
        const btnSkip = document.getElementById('btn-skip-onboarding');
        const btnAddLevel = document.getElementById('btn-add-level-onboarding');
        const levelsContainer = document.getElementById('onboarding-levels');
        
        // If onboarding elements don't exist, skip setup
        if (!btnNext && !btnPrev && !btnFinish && !levelsContainer) {
            console.log('Onboarding elements not found - skipping onboarding setup');
            return;
        }
        
        // Next/Continue button
        if (btnNext) btnNext.addEventListener('click', nextStep);
        
        // Back button
        if (btnPrev) btnPrev.addEventListener('click', prevStep);
        
        // Finish button
        if (btnFinish) btnFinish.addEventListener('click', finishOnboarding);
        
        // Skip button
        if (btnSkip) btnSkip.addEventListener('click', skipOnboarding);
        
        // Add level button
        if (btnAddLevel) btnAddLevel.addEventListener('click', addLevel);
        
        // Level removal (delegated)
        if (levelsContainer) {
            levelsContainer.addEventListener('click', (e) => {
                if (e.target.closest('.btn-remove-level')) {
                    const item = e.target.closest('.level-item');
                    if (item) {
                        const index = parseInt(item.dataset.index);
                        removeLevel(index);
                    }
                }
            });
            
            // Level name input (update on change)
            levelsContainer.addEventListener('input', (e) => {
                if (e.target.classList.contains('level-name-input')) {
                    const item = e.target.closest('.level-item');
                    if (item) {
                        const index = parseInt(item.dataset.index);
                        if (tempLevels[index]) {
                            tempLevels[index].name = e.target.value;
                        }
                    }
                }
            });
            
            // Enter key to add new level or proceed
            levelsContainer.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && e.target.classList.contains('level-name-input')) {
                    e.preventDefault();
                    const item = e.target.closest('.level-item');
                    const index = parseInt(item.dataset.index);
                    
                    // If this is the last input and it has a value, add new level
                    if (index === tempLevels.length - 1 && e.target.value.trim()) {
                        addLevel();
                    } else {
                        // Otherwise proceed to next step
                        nextStep();
                    }
                }
            });
        }
    }
    
    // ============================================
    // Initialize
    // ============================================
    
    function init() {
        setupEventListeners();
    }
    
    // Initialize when DOM ready
    document.addEventListener('DOMContentLoaded', init);
    
    // ============================================
    // Public API
    // ============================================
    
    return {
        show,
        hide,
        goToStep,
        nextStep,
        prevStep,
        finishOnboarding,
        getCurrentStep: () => currentStep
    };
})();

// Export
window.OnboardingManager = OnboardingManager;

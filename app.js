/**
 * Hierarchy Builder - Core Application
 * State management, localStorage persistence, entity CRUD operations
 */

// ============================================
// Application State
// ============================================

const AppState = {
    levels: [],
    entities: [],
    selectedIds: new Set(),
    sortColumn: null,
    sortDirection: 'asc',
    filterIssuesOnly: false,
    filterLevel: '',
    searchQuery: '',
    onboardingComplete: false,
    hierarchyStatus: 'editing', // 'editing', 'draft', 'published'
    currentView: 'table', // 'table', 'tree'
    // Pagination for large datasets
    pageSize: 100,
    currentPage: 1,
    showAllRows: false
};

// Storage keys
const STORAGE_KEYS = {
    LEVELS: 'hierarchy_levels',
    ENTITIES: 'hierarchy_entities',
    HAS_COMPLETED_ONBOARDING: 'hierarchy_onboarding_complete',
    HIERARCHY_STATUS: 'hierarchy_status'
};

// ============================================
// Utility Functions
// ============================================

function generateId() {
    return 'id_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// ============================================
// Entity Status Logic
// ============================================

function getEntityStatus(entity) {
    const validation = validateEntity(entity);
    return validation.hasErrors ? 'draft' : 'active';
}

function validateEntity(entity) {
    const errors = {
        entity: null,
        entityId: null,
        level: null,
        parent: null,
        entityType: null,
        // Type-specific required fields
        openDate: null,
        buildingType: null,
        floorArea: null,
        leaseType: null,
        country: null,
        operationalControl: null,
        entityCategory: null
    };
    let hasErrors = false;
    
    // Helper to check if field is empty
    const isEmpty = (val) => !val || val.trim() === '';
    
    // Check entity name (required for all)
    if (isEmpty(entity.entity)) {
        errors.entity = 'required';
        hasErrors = true;
    }
    
    // Check entity ID - optional but must be unique if provided
    if (entity.entityId && entity.entityId.trim() !== '') {
        const duplicateId = AppState.entities.some(e => 
            e.id !== entity.id && 
            e.entityId && 
            e.entityId.toLowerCase() === entity.entityId.toLowerCase()
        );
        if (duplicateId) {
            errors.entityId = 'duplicate';
            hasErrors = true;
        }
    }
    
    // Check level (required for all) - must match a configured level
    if (isEmpty(entity.level)) {
        errors.level = 'required';
        hasErrors = true;
    } else {
        const levelExists = AppState.levels.some(l => l.name.toLowerCase() === entity.level.toLowerCase());
        if (!levelExists) {
            errors.level = 'invalid';
            hasErrors = true;
        }
    }
    
    // Check entity type (required for all) - must be 'General' or 'Location'
    if (isEmpty(entity.entityType)) {
        errors.entityType = 'required';
        hasErrors = true;
    } else {
        const validTypes = ['general', 'location'];
        if (!validTypes.includes(entity.entityType.toLowerCase())) {
            errors.entityType = 'invalid';
            hasErrors = true;
        }
    }
    
    // Check parent (required for non-top-level)
    const levelIndex = AppState.levels.findIndex(l => l.name.toLowerCase() === entity.level?.toLowerCase());
    const needsParent = levelIndex > 0;
    
    if (needsParent) {
        if (isEmpty(entity.parent)) {
            errors.parent = 'required';
            hasErrors = true;
        } else {
            // Check if parent exists as an entity
            const parentExists = AppState.entities.some(e => 
                e.entity && e.entity.toLowerCase() === entity.parent.toLowerCase() && e.id !== entity.id
            );
            if (!parentExists) {
                errors.parent = 'notfound';
                hasErrors = true;
            }
        }
    }
    
    // Type-specific required fields
    const entityType = (entity.entityType || '').toLowerCase();
    
    if (entityType === 'location') {
        // Location entities require: Open Date, Building Type, Floor Area, Lease Type, Country, Operational Control, Entity Category
        if (isEmpty(entity.openDate)) {
            errors.openDate = 'required';
            hasErrors = true;
        }
        if (isEmpty(entity.buildingType)) {
            errors.buildingType = 'required';
            hasErrors = true;
        }
        if (isEmpty(entity.floorArea)) {
            errors.floorArea = 'required';
            hasErrors = true;
        }
        if (isEmpty(entity.leaseType)) {
            errors.leaseType = 'required';
            hasErrors = true;
        }
        if (isEmpty(entity.country)) {
            errors.country = 'required';
            hasErrors = true;
        }
        if (isEmpty(entity.operationalControl)) {
            errors.operationalControl = 'required';
            hasErrors = true;
        }
        if (isEmpty(entity.entityCategory)) {
            errors.entityCategory = 'required';
            hasErrors = true;
        }
    } else if (entityType === 'general') {
        // General entities require: Open Date, Operational Control, Entity Category
        if (isEmpty(entity.openDate)) {
            errors.openDate = 'required';
            hasErrors = true;
        }
        if (isEmpty(entity.operationalControl)) {
            errors.operationalControl = 'required';
            hasErrors = true;
        }
        if (isEmpty(entity.entityCategory)) {
            errors.entityCategory = 'required';
            hasErrors = true;
        }
    }
    
    return { errors, hasErrors };
}

function getMissingFields(entity) {
    const validation = validateEntity(entity);
    const missing = [];
    
    Object.keys(validation.errors).forEach(field => {
        if (validation.errors[field]) {
            missing.push(field);
        }
    });
    
    return missing;
}

function getFieldError(entity, field) {
    const validation = validateEntity(entity);
    return validation.errors[field];
}

// ============================================
// Data Persistence (localStorage)
// ============================================

function saveToStorage() {
    try {
        localStorage.setItem(STORAGE_KEYS.LEVELS, JSON.stringify(AppState.levels));
        localStorage.setItem(STORAGE_KEYS.ENTITIES, JSON.stringify(AppState.entities));
        localStorage.setItem(STORAGE_KEYS.HIERARCHY_STATUS, AppState.hierarchyStatus);
    } catch (e) {
        console.error('Failed to save to localStorage:', e);
        showToast('Failed to save data', 'error');
    }
}

function saveAsDraft() {
    AppState.hierarchyStatus = 'draft';
    saveToStorage();
    renderAll();
    showToast('Hierarchy saved as draft', 'success');
}

function publishHierarchy() {
    // Check if all entities are valid
    const hasErrors = AppState.entities.some(e => getEntityStatus(e) === 'draft');
    if (hasErrors) {
        showToast('Cannot publish - some entities are incomplete. Fix all issues first.', 'error');
        return false;
    }
    
    AppState.hierarchyStatus = 'published';
    saveToStorage();
    renderAll();
    showToast('Hierarchy published successfully!', 'success');
    return true;
}

function editHierarchy() {
    AppState.hierarchyStatus = 'editing';
    saveToStorage();
    renderAll();
}

function switchView(view) {
    AppState.currentView = view;
    renderAll();
}

function loadFromStorage() {
    try {
        const levels = localStorage.getItem(STORAGE_KEYS.LEVELS);
        const entities = localStorage.getItem(STORAGE_KEYS.ENTITIES);
        const status = localStorage.getItem(STORAGE_KEYS.HIERARCHY_STATUS);
        
        if (levels) {
            AppState.levels = JSON.parse(levels);
        }
        if (entities) {
            AppState.entities = JSON.parse(entities);
        }
        if (status) {
            AppState.hierarchyStatus = status;
        }
        
        AppState.onboardingComplete = localStorage.getItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING) === 'true';
    } catch (e) {
        console.error('Failed to load from localStorage:', e);
        showToast('Failed to load saved data', 'error');
    }
}

function clearStorage() {
    try {
        localStorage.removeItem(STORAGE_KEYS.LEVELS);
        localStorage.removeItem(STORAGE_KEYS.ENTITIES);
        localStorage.removeItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING);
        AppState.levels = [];
        AppState.entities = [];
        AppState.selectedIds.clear();
        AppState.onboardingComplete = false;
    } catch (e) {
        console.error('Failed to clear localStorage:', e);
    }
}

function hasCompletedOnboarding() {
    return localStorage.getItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING) === 'true';
}

function setOnboardingComplete() {
    localStorage.setItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING, 'true');
    AppState.onboardingComplete = true;
}

// ============================================
// Export / Import
// ============================================

function exportData() {
    const data = {
        version: '1.0',
        exportDate: new Date().toISOString(),
        levels: AppState.levels,
        entities: AppState.entities
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `hierarchy_export_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast('Data exported successfully', 'success');
}

function importData(file) {
    const reader = new FileReader();
    
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            
            if (!data.levels || !data.entities) {
                throw new Error('Invalid file format');
            }
            
            AppState.levels = data.levels;
            AppState.entities = data.entities;
            saveToStorage();
            setOnboardingComplete();
            
            renderAll();
            showToast(`Imported ${data.entities.length} entities`, 'success');
        } catch (err) {
            console.error('Import error:', err);
            showToast('Failed to import file. Invalid format.', 'error');
        }
    };
    
    reader.onerror = function() {
        showToast('Failed to read file', 'error');
    };
    
    reader.readAsText(file);
}

// ============================================
// Level Management (CRUD)
// ============================================

function addLevel(name) {
    const level = {
        id: generateId(),
        name: name.trim(),
        order: AppState.levels.length
    };
    AppState.levels.push(level);
    saveToStorage();
    return level;
}

function updateLevel(id, name) {
    const level = AppState.levels.find(l => l.id === id);
    if (level) {
        const oldName = level.name;
        level.name = name.trim();
        
        // Update entities that reference this level
        AppState.entities.forEach(entity => {
            if (entity.level?.toLowerCase() === oldName.toLowerCase()) {
                entity.level = level.name;
            }
        });
        
        saveToStorage();
    }
}

function deleteLevel(id) {
    const level = AppState.levels.find(l => l.id === id);
    if (level) {
        // Remove entities at this level
        AppState.entities = AppState.entities.filter(e => e.level?.toLowerCase() !== level.name.toLowerCase());
        
        // Remove the level
        AppState.levels = AppState.levels.filter(l => l.id !== id);
        
        // Reorder remaining levels
        AppState.levels.forEach((l, index) => {
            l.order = index;
        });
        
        saveToStorage();
    }
}

function reorderLevels(orderedIds) {
    const reordered = [];
    orderedIds.forEach((id, index) => {
        const level = AppState.levels.find(l => l.id === id);
        if (level) {
            level.order = index;
            reordered.push(level);
        }
    });
    AppState.levels = reordered;
    saveToStorage();
}

function getLevelByName(name) {
    if (!name) return null;
    return AppState.levels.find(l => l.name.toLowerCase() === name.toLowerCase());
}

// ============================================
// Entity Management (CRUD)
// ============================================

function createEntity(data = {}) {
    const entity = {
        id: generateId(),
        parent: data.parent || '',
        entity: data.entity || '',
        entityId: data.entityId || '',
        level: data.level || '',
        entityType: data.entityType || '', // Required: 'General' or 'Location'
        // Optional fields - parse dates from Excel serial numbers
        openDate: parseExcelDate(data.openDate) || '',
        buildingType: data.buildingType || '',
        floorArea: data.floorArea || '',
        leaseType: data.leaseType || '',
        country: data.country || '',
        address: data.address || '',
        city: data.city || '',
        state: data.state || '',
        postalCode: data.postalCode || '',
        operationalControl: data.operationalControl || '',
        entityCategory: data.entityCategory || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    
    AppState.entities.push(entity);
    saveToStorage();
    return entity;
}

// Create entity without saving to storage (for bulk operations)
function createEntityBatch(data) {
    const entity = {
        id: generateId(),
        // Required fields
        parent: data.parent || '',
        entity: data.entity || '',
        entityId: data.entityId || '',
        level: data.level || '',
        entityType: data.entityType || '',
        // Optional fields - parse dates from Excel serial numbers
        openDate: parseExcelDate(data.openDate) || '',
        buildingType: data.buildingType || '',
        floorArea: data.floorArea || '',
        leaseType: data.leaseType || '',
        country: data.country || '',
        address: data.address || '',
        city: data.city || '',
        state: data.state || '',
        postalCode: data.postalCode || '',
        operationalControl: data.operationalControl || '',
        entityCategory: data.entityCategory || '',
        // System fields
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    
    AppState.entities.push(entity);
    // Don't save to storage - caller will do it once at the end
    return entity;
}

// Parse Excel serial date numbers to readable date strings
function parseExcelDate(value) {
    if (!value) return '';
    
    // If it's already a string that looks like a date, return it
    if (typeof value === 'string') {
        // Check if it's a number string (Excel serial date)
        const num = parseFloat(value);
        if (!isNaN(num) && num > 25000 && num < 60000) {
            // Excel serial date: days since 1900-01-01 (with Excel's leap year bug)
            const excelEpoch = new Date(1899, 11, 30); // Dec 30, 1899
            const date = new Date(excelEpoch.getTime() + num * 24 * 60 * 60 * 1000);
            return formatDate(date);
        }
        // Already a date string
        return value.trim();
    }
    
    // If it's a number, convert from Excel serial
    if (typeof value === 'number' && value > 25000 && value < 60000) {
        const excelEpoch = new Date(1899, 11, 30);
        const date = new Date(excelEpoch.getTime() + value * 24 * 60 * 60 * 1000);
        return formatDate(date);
    }
    
    return String(value);
}

// Format date as short date (MM/DD/YYYY)
function formatDate(date) {
    if (!(date instanceof Date) || isNaN(date)) return '';
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const year = date.getFullYear();
    return `${month}/${day}/${year}`;
}

function updateEntity(id, updates) {
    const entity = AppState.entities.find(e => e.id === id);
    if (entity) {
        Object.assign(entity, updates, { updatedAt: new Date().toISOString() });
        saveToStorage();
        return entity;
    }
    return null;
}

function deleteEntity(id) {
    AppState.entities = AppState.entities.filter(e => e.id !== id);
    AppState.selectedIds.delete(id);
    saveToStorage();
}

function deleteEntities(ids) {
    ids.forEach(id => {
        AppState.selectedIds.delete(id);
    });
    
    AppState.entities = AppState.entities.filter(e => !ids.includes(e.id));
    saveToStorage();
}

function getEntityById(id) {
    return AppState.entities.find(e => e.id === id);
}

function getEntitiesByLevel(levelName) {
    return AppState.entities.filter(e => e.level?.toLowerCase() === levelName?.toLowerCase());
}

// ============================================
// Bulk Operations - Direct paste into table
// ============================================

function bulkCreateEntities(entitiesData) {
    const created = [];
    
    entitiesData.forEach(data => {
        const entity = createEntity(data);
        created.push(entity);
    });
    
    return created;
}

// Chunked bulk create for large datasets - processes in batches to avoid UI freeze
async function bulkCreateEntitiesChunked(entitiesData, chunkSize = 200, onProgress = null) {
    const totalRows = entitiesData.length;
    const totalChunks = Math.ceil(totalRows / chunkSize);
    
    // For very large datasets, use smaller chunks and longer delays
    let actualChunkSize = chunkSize;
    let delayMs = 20;
    
    if (totalRows > 7000) {
        actualChunkSize = 50;  // Very small chunks for huge datasets
        delayMs = 150;         // Longer delay to let GC run
    } else if (totalRows > 5000) {
        actualChunkSize = 75;
        delayMs = 100;
    } else if (totalRows > 2000) {
        actualChunkSize = 100;
        delayMs = 50;
    }
    
    let processedCount = 0;
    
    for (let i = 0; i < totalRows; i += actualChunkSize) {
        const endIdx = Math.min(i + actualChunkSize, totalRows);
        const chunkNumber = Math.floor(i / actualChunkSize) + 1;
        
        // Process this chunk - create entities directly in AppState
        for (let j = i; j < endIdx; j++) {
            createEntityBatchLightweight(entitiesData[j]);
            processedCount++;
        }
        
        // Report progress
        if (onProgress) {
            onProgress(chunkNumber, totalChunks, processedCount, totalRows);
        }
        
        // Yield to UI and allow garbage collection
        if (endIdx < totalRows) {
            await new Promise(resolve => setTimeout(resolve, delayMs));
        }
    }
    
    // Save to storage ONCE at the end - with error handling for quota
    try {
        saveToStorageSafe();
    } catch (e) {
        console.warn('Could not save to localStorage (data too large):', e);
        showToast('Data imported but too large to auto-save. Use Export to backup.', 'warning');
    }
    
    return { count: processedCount };
}

// Ultra-lightweight entity creation for bulk imports - minimal object creation
function createEntityBatchLightweight(data) {
    AppState.entities.push({
        id: generateId(),
        parent: data.parent || '',
        entity: data.entity || '',
        entityId: data.entityId || '',
        level: data.level || '',
        entityType: data.entityType || '',
        openDate: parseExcelDate(data.openDate) || '',
        buildingType: data.buildingType || '',
        floorArea: data.floorArea || '',
        leaseType: data.leaseType || '',
        country: data.country || '',
        address: data.address || '',
        city: data.city || '',
        state: data.state || '',
        postalCode: data.postalCode || '',
        operationalControl: data.operationalControl || '',
        entityCategory: data.entityCategory || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    });
}

// Safe storage save that handles quota errors
function saveToStorageSafe() {
    try {
        const entitiesJson = JSON.stringify(AppState.entities);
        
        // Check size before saving (localStorage limit is ~5MB)
        const sizeInMB = new Blob([entitiesJson]).size / (1024 * 1024);
        
        if (sizeInMB > 4.5) {
            console.warn(`Data size (${sizeInMB.toFixed(2)}MB) approaching localStorage limit`);
            // Try to save anyway but warn user
            showToast(`Large dataset (${sizeInMB.toFixed(1)}MB) - consider exporting as backup`, 'warning');
        }
        
        localStorage.setItem(STORAGE_KEYS.LEVELS, JSON.stringify(AppState.levels));
        localStorage.setItem(STORAGE_KEYS.ENTITIES, entitiesJson);
        localStorage.setItem(STORAGE_KEYS.HIERARCHY_STATUS, AppState.hierarchyStatus);
    } catch (e) {
        if (e.name === 'QuotaExceededError' || e.code === 22) {
            console.error('localStorage quota exceeded');
            throw new Error('Storage quota exceeded - data too large');
        }
        throw e;
    }
}

// Make it available globally
window.bulkCreateEntitiesChunked = bulkCreateEntitiesChunked;

// Parse pasted data: columns are Parent, Entity, ID, Level
// Also detects header rows and tries to map columns intelligently
function parsePasteData(text, startColumnIndex = 0) {
    // Split by newlines first, then trim each line's trailing whitespace only
    // Don't trim leading whitespace as it may contain significant tabs
    const lines = text.split('\n').map(line => line.replace(/\s+$/, '')).filter(line => line.length > 0);
    const entities = [];
    
    if (lines.length === 0) return entities;
    
    // Column order for offset-based pasting
    const columnOrder = ['parent', 'entity', 'entityId', 'level', 'entityType', 
                        'openDate', 'buildingType', 'floorArea', 'leaseType', 
                        'country', 'address', 'city', 'state', 'postalCode', 
                        'operationalControl', 'entityCategory'];
    
    // All supported fields with possible header variations
    const fieldMappings = {
        parent: ['parent'],
        entity: ['entity', 'name', 'node', 'site'],
        entityId: ['id', 'code', 'entity id', 'entityid', 'site id'],
        level: ['level', 'tier'],
        entityType: ['entity type', 'entitytype', 'type'],
        openDate: ['open date', 'opendate', 'open', 'date opened'],
        buildingType: ['building type', 'buildingtype', 'building'],
        floorArea: ['floor area', 'floorarea', 'area', 'sqft', 'sq ft', 'square feet'],
        leaseType: ['lease type', 'leasetype', 'lease'],
        country: ['country'],
        address: ['address', 'street', 'street address'],
        city: ['city'],
        state: ['state', 'province', 'region'],
        postalCode: ['postal code', 'postalcode', 'zip', 'zip code', 'zipcode', 'postcode'],
        operationalControl: ['operational control', 'operationalcontrol', 'op control', 'control'],
        entityCategory: ['entity category', 'entitycategory', 'category']
    };
    
    // Check if first row is a header - be strict: only recognize as header if it has
    // multiple EXACT matches to known header keywords
    const headerCols = lines[0].split('\t').map(c => c.trim().toLowerCase());
    let columnMap = null;
    let startIndex = 0;
    
    // Strict header keywords - only exact matches count
    const strictHeaderKeywords = ['parent', 'entity', 'level', 'entity type', 'entitytype',
                                   'open date', 'opendate', 'building type', 'buildingtype',
                                   'floor area', 'floorarea', 'lease type', 'leasetype', 
                                   'country', 'address', 'city', 'state', 'postal code', 
                                   'postalcode', 'zip', 'zipcode', 'operational control',
                                   'operationalcontrol', 'op control', 'entity category',
                                   'entitycategory', 'category', 'id', 'name', 'tier'];
    
    // Count EXACT header matches only
    let exactHeaderMatches = 0;
    headerCols.forEach(col => {
        if (strictHeaderKeywords.includes(col)) {
            exactHeaderMatches++;
        }
    });
    
    // Only consider it a header if we have at least 3 EXACT header keyword matches
    const hasHeader = exactHeaderMatches >= 3;
    
    if (hasHeader) {
        // Parse header to map columns
        columnMap = {};
        
        // Initialize all fields as undefined
        Object.keys(fieldMappings).forEach(field => columnMap[field] = undefined);
        
        // Map each header column to a field
        headerCols.forEach((col, index) => {
            for (const [field, keywords] of Object.entries(fieldMappings)) {
                if (columnMap[field] === undefined) {
                    // Check for exact match first, then partial
                    if (keywords.includes(col) || keywords.some(kw => col.includes(kw))) {
                        columnMap[field] = index;
                        break;
                    }
                }
            }
        });
        
        startIndex = 1; // Skip header row
        console.log('Detected header row:', lines[0]);
        console.log('Column mapping:', columnMap);
    } else {
        console.log('No header detected - using default column order');
    }
    
    // Process data rows
    for (let i = startIndex; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) continue;
        
        const cols = line.split('\t');
        
        let entityData = {};
        
        if (columnMap) {
            // Use detected column mapping
            Object.keys(fieldMappings).forEach(field => {
                entityData[field] = columnMap[field] !== undefined ? (cols[columnMap[field]]?.trim() || '') : '';
            });
        } else {
            // Default column order with offset support
            // If startColumnIndex > 0, pasted columns map starting from that field
            entityData = {};
            
            // Initialize all fields as empty
            columnOrder.forEach(field => entityData[field] = '');
            
            // Map pasted columns starting from startColumnIndex
            cols.forEach((col, i) => {
                const fieldIndex = startColumnIndex + i;
                if (fieldIndex < columnOrder.length) {
                    entityData[columnOrder[fieldIndex]] = col?.trim() || '';
                }
            });
        }
        
        // Add if we have any meaningful data (at least one non-empty field)
        const hasData = Object.values(entityData).some(val => val && val.trim());
        if (hasData) {
            entities.push(entityData);
        }
    }
    
    console.log('Parsed entities:', entities);
    return entities;
}

// ============================================
// Filtering and Sorting
// ============================================

function getFilteredEntities() {
    let filtered = [...AppState.entities];
    
    // Filter by issues only
    if (AppState.filterIssuesOnly) {
        filtered = filtered.filter(e => getEntityStatus(e) === 'draft');
    }
    
    // Filter by level
    if (AppState.filterLevel) {
        filtered = filtered.filter(e => e.level?.toLowerCase() === AppState.filterLevel.toLowerCase());
    }
    
    // Search filter
    if (AppState.searchQuery) {
        const query = AppState.searchQuery.toLowerCase();
        filtered = filtered.filter(e => 
            (e.entity || '').toLowerCase().includes(query) ||
            (e.entityId || '').toLowerCase().includes(query) ||
            (e.parent || '').toLowerCase().includes(query) ||
            (e.level || '').toLowerCase().includes(query)
        );
    }
    
    // Sorting
    if (AppState.sortColumn) {
        filtered.sort((a, b) => {
            let valA, valB;
            
            if (AppState.sortColumn === 'status') {
                valA = getEntityStatus(a);
                valB = getEntityStatus(b);
            } else {
                valA = a[AppState.sortColumn] || '';
                valB = b[AppState.sortColumn] || '';
            }
            
            if (typeof valA === 'string') {
                valA = valA.toLowerCase();
                valB = valB.toLowerCase();
            }
            
            if (valA < valB) return AppState.sortDirection === 'asc' ? -1 : 1;
            if (valA > valB) return AppState.sortDirection === 'asc' ? 1 : -1;
            return 0;
        });
    }
    
    return filtered;
}

function setSort(column) {
    if (AppState.sortColumn === column) {
        AppState.sortDirection = AppState.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        AppState.sortColumn = column;
        AppState.sortDirection = 'asc';
    }
    renderTable();
}

// ============================================
// Statistics
// ============================================

function getStats() {
    const total = AppState.entities.length;
    let active = 0;
    let draft = 0;
    
    AppState.entities.forEach(entity => {
        if (getEntityStatus(entity) === 'active') {
            active++;
        } else {
            draft++;
        }
    });
    
    return { total, active, draft };
}

// ============================================
// Toast Notifications
// ============================================

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icons = {
        success: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
        error: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        warning: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
        info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
    };
    
    toast.innerHTML = `
        <span class="toast-icon">${icons[type] || icons.info}</span>
        <span class="toast-message">${message}</span>
    `;
    
    container.appendChild(toast);
    
    // Auto-remove after 4 seconds
    setTimeout(() => {
        toast.classList.add('hiding');
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 4000);
}

// ============================================
// Rendering Functions
// ============================================

function renderTable() {
    const tbody = document.getElementById('table-body');
    const tableContainer = document.querySelector('.table-container');
    const table = document.getElementById('entities-table');
    const treeContainer = document.getElementById('tree-view-container');
    const pasteHint = document.querySelector('.paste-hint');
    
    // Show table, hide tree
    if (tableContainer) tableContainer.style.display = '';
    if (table) table.style.display = '';
    if (treeContainer) treeContainer.style.display = 'none';
    if (pasteHint) pasteHint.style.display = '';
    
    const filtered = getFilteredEntities();
    
    tbody.innerHTML = '';
    
    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr class="empty-row">
                <td colspan="19">
                    ${AppState.entities.length === 0 
                        ? 'No entities yet. Click "Add Entity" or paste from Excel (Ctrl+V)'
                        : 'No entities match your filters'}
                </td>
            </tr>
        `;
        return;
    }
    
    // Pagination: only render visible rows
    const totalRows = filtered.length;
    const maxVisibleRows = AppState.showAllRows ? totalRows : (AppState.currentPage * AppState.pageSize);
    const visibleEntities = filtered.slice(0, maxVisibleRows);
    const hasMoreRows = totalRows > maxVisibleRows;
    
    visibleEntities.forEach(entity => {
        const status = getEntityStatus(entity);
        const validation = validateEntity(entity);
        const isSelected = AppState.selectedIds.has(entity.id);
        
        // Find level info
        const levelIndex = AppState.levels.findIndex(l => l.name.toLowerCase() === (entity.level || '').toLowerCase());
        const isTopLevel = levelIndex === 0;
        
        // Determine cell classes based on error type
        const getCellClass = (field, baseClass) => {
            const error = validation.errors[field];
            if (!error) return `${baseClass} editable`;
            if (error === 'required') return `${baseClass} editable missing-field`;
            return `${baseClass} editable error-field`;
        };
        
        // Get tooltip for errors
        const getTooltip = (field) => {
            const error = validation.errors[field];
            if (!error) return '';
            if (error === 'required') return 'title="Required field"';
            if (error === 'invalid') {
                if (field === 'level') return 'title="Level does not match configured levels"';
                if (field === 'entityType') return 'title="Must be General or Location"';
                return 'title="Invalid value"';
            }
            if (error === 'notfound') return 'title="Parent entity not found"';
            if (error === 'duplicate') return 'title="Duplicate ID - must be unique"';
            return '';
        };
        
        const row = document.createElement('tr');
        row.dataset.id = entity.id;
        row.className = `${isSelected ? 'selected' : ''}`;
        
        // Helper to render cell
        const cell = (field, value, extraClass = '') => {
            const classes = getCellClass(field, `col-${field}`) + (extraClass ? ' ' + extraClass : '');
            const tooltip = getTooltip(field);
            const display = value ? escapeHtml(value) : '<span class="cell-placeholder">—</span>';
            return `<td class="${classes}" data-field="${field}" ${tooltip}>${display}</td>`;
        };
        
        row.innerHTML = `
            <td class="col-checkbox">
                <input type="checkbox" class="row-checkbox" ${isSelected ? 'checked' : ''}>
            </td>
            ${cell('parent', entity.parent)}
            ${cell('entity', entity.entity)}
            ${cell('entityId', entity.entityId)}
            ${cell('level', entity.level)}
            ${cell('entityType', entity.entityType)}
            ${cell('openDate', entity.openDate)}
            ${cell('buildingType', entity.buildingType)}
            ${cell('floorArea', entity.floorArea)}
            ${cell('leaseType', entity.leaseType)}
            ${cell('country', entity.country)}
            ${cell('address', entity.address)}
            ${cell('city', entity.city)}
            ${cell('state', entity.state)}
            ${cell('postalCode', entity.postalCode)}
            ${cell('operationalControl', entity.operationalControl)}
            ${cell('entityCategory', entity.entityCategory)}
            <td class="col-status">
                <span class="status-text ${status}">${status === 'active' ? 'Complete' : 'Incomplete'}</span>
            </td>
            <td class="col-actions">
                <button class="actions-btn btn-delete-row" title="Delete">×</button>
            </td>
        `;
        
        tbody.appendChild(row);
    });
    
    // Add "Load more" row if there are more entities to show
    if (hasMoreRows) {
        const remainingRows = totalRows - maxVisibleRows;
        const loadMoreRow = document.createElement('tr');
        loadMoreRow.className = 'load-more-row';
        loadMoreRow.innerHTML = `
            <td colspan="19" class="load-more-cell">
                <button class="btn-load-more" onclick="loadMoreRows()">
                    Load More (${remainingRows.toLocaleString()} remaining of ${totalRows.toLocaleString()} total)
                </button>
                <button class="btn-load-all" onclick="loadAllRows()">
                    Load All
                </button>
            </td>
        `;
        tbody.appendChild(loadMoreRow);
    }
    
    // Update sort headers
    document.querySelectorAll('.data-table th.sortable').forEach(th => {
        th.classList.remove('sorted', 'asc', 'desc');
        if (th.dataset.column === AppState.sortColumn) {
            th.classList.add('sorted', AppState.sortDirection);
        }
    });
}

// Load more rows (pagination)
function loadMoreRows() {
    AppState.currentPage++;
    renderTable();
}

// Load all rows (use with caution for very large datasets)
function loadAllRows() {
    AppState.showAllRows = true;
    showToast('Loading all rows... This may take a moment for large datasets.', 'info');
    setTimeout(() => {
        renderTable();
    }, 50);
}

// Reset pagination when filters change
function resetPagination() {
    AppState.currentPage = 1;
    AppState.showAllRows = false;
}

// Make functions available globally
window.loadMoreRows = loadMoreRows;
window.loadAllRows = loadAllRows;

function renderLevelFilter() {
    const select = document.getElementById('filter-level');
    select.innerHTML = '<option value="">Any</option>';
    
    AppState.levels.forEach(level => {
        const option = document.createElement('option');
        option.value = level.name;
        option.textContent = level.name;
        if (level.name === AppState.filterLevel) {
            option.selected = true;
        }
        select.appendChild(option);
    });
}

function renderLevelsTable() {
    const tbody = document.getElementById('levels-table-body');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    if (AppState.levels.length === 0) {
        tbody.innerHTML = `
            <tr class="empty-row">
                <td colspan="4">No levels configured. Add your first level to get started.</td>
            </tr>
        `;
        return;
    }
    
    AppState.levels.forEach((level, index) => {
        const entityCount = AppState.entities.filter(e => 
            e.level && e.level.toLowerCase() === level.name.toLowerCase()
        ).length;
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td style="text-align: center; color: var(--text-muted);">${index + 1}</td>
            <td style="font-weight: 500;">${escapeHtml(level.name)}</td>
            <td style="text-align: center;">${entityCount}</td>
            <td style="text-align: center;">
                <button class="actions-btn" data-level-id="${level.id}" title="Delete level">•••</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function switchTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    
    // Update tab content
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.add('hidden');
    });
    
    const targetContent = document.getElementById(`${tabName}-tab`);
    if (targetContent) {
        targetContent.classList.remove('hidden');
    }
    
    // Render appropriate content
    if (tabName === 'levels') {
        renderLevelsTable();
    } else if (tabName === 'entities') {
        renderTable();
    }
}

function renderStats() {
    const stats = getStats();
    document.getElementById('stat-total').textContent = stats.total;
    document.getElementById('stat-active').textContent = stats.active;
    document.getElementById('stat-draft').textContent = stats.draft;
    
    // Update toolbar counts
    const countComplete = document.getElementById('count-complete');
    const countIncomplete = document.getElementById('count-incomplete');
    if (countComplete) countComplete.textContent = stats.active;
    if (countIncomplete) countIncomplete.textContent = stats.draft;
}

function renderAll() {
    renderLevelFilter();
    renderLevelsTable();
    renderStats();
    updateDeleteSelectedButton();
    updateStatusUI();
    
    // Render appropriate view
    if (AppState.currentView === 'tree' && AppState.hierarchyStatus !== 'editing') {
        renderTreeView();
    } else {
        renderTable();
    }
}

function updateStatusUI() {
    const statusBadge = document.getElementById('hierarchy-status-badge');
    const saveBtn = document.getElementById('btn-save-draft');
    const publishBtn = document.getElementById('btn-publish');
    const editBtn = document.getElementById('btn-edit-hierarchy');
    const viewToggle = document.getElementById('view-toggle');
    
    if (statusBadge) {
        statusBadge.className = 'status-badge-header ' + AppState.hierarchyStatus;
        const labels = {
            'editing': 'Editing',
            'draft': 'Draft',
            'published': 'Published'
        };
        statusBadge.textContent = labels[AppState.hierarchyStatus];
    }
    
    // Show/hide buttons based on status
    if (saveBtn) saveBtn.style.display = AppState.hierarchyStatus === 'editing' ? '' : 'none';
    if (publishBtn) publishBtn.style.display = AppState.hierarchyStatus !== 'published' ? '' : 'none';
    if (editBtn) editBtn.style.display = AppState.hierarchyStatus !== 'editing' ? '' : 'none';
    if (viewToggle) viewToggle.style.display = AppState.hierarchyStatus !== 'editing' ? '' : 'none';
}

function renderTreeView() {
    const container = document.getElementById('tree-view-container');
    const tableContainer = document.querySelector('.table-container');
    const pasteHint = document.querySelector('.paste-hint');
    const table = document.getElementById('entities-table');
    
    if (!container) return;
    
    // Show tree, hide table
    container.style.display = 'block';
    if (tableContainer) tableContainer.style.display = 'none';
    if (table) table.style.display = 'none';
    if (pasteHint) pasteHint.style.display = 'none';
    
    // Build tree structure
    const tree = buildTreeStructure();
    
    container.innerHTML = `
        <div class="tree-header">
            <h3>Hierarchy Tree View</h3>
            <span class="tree-count">${AppState.entities.length} entities</span>
        </div>
        <div class="tree-content">
            ${renderTreeNodes(tree, 0)}
        </div>
    `;
}

function buildTreeStructure() {
    // Get top-level entities (no parent or parent not found)
    const topLevel = AppState.entities.filter(e => {
        if (!e.parent || e.parent.trim() === '') return true;
        return !AppState.entities.some(p => p.entity && p.entity.toLowerCase() === e.parent.toLowerCase());
    });
    
    function getChildren(parentName) {
        return AppState.entities.filter(e => 
            e.parent && e.parent.toLowerCase() === parentName.toLowerCase()
        );
    }
    
    function buildNode(entity) {
        const children = getChildren(entity.entity);
        return {
            entity: entity,
            children: children.map(buildNode)
        };
    }
    
    return topLevel.map(buildNode);
}

function renderTreeNodes(nodes, depth) {
    if (!nodes || nodes.length === 0) return '<div class="tree-empty">No entities at this level</div>';
    
    return nodes.map(node => {
        const entity = node.entity;
        const status = getEntityStatus(entity);
        const hasChildren = node.children && node.children.length > 0;
        
        const statusLabel = status === 'active' ? 'complete' : 'incomplete';
        return `
            <div class="tree-node" style="--depth: ${depth}">
                <div class="tree-node-content ${status}">
                    <span class="tree-expand ${hasChildren ? 'has-children' : ''}">${hasChildren ? '▼' : '•'}</span>
                    <span class="tree-entity">${escapeHtml(entity.entity || '(unnamed)')}</span>
                    <span class="tree-id">${escapeHtml(entity.entityId || '')}</span>
                    <span class="tree-level">${escapeHtml(entity.level || '')}</span>
                    <span class="tree-status ${status}">${statusLabel}</span>
                </div>
                ${hasChildren ? `<div class="tree-children">${renderTreeNodes(node.children, depth + 1)}</div>` : ''}
            </div>
        `;
    }).join('');
}

function updateDeleteSelectedButton() {
    const btn = document.getElementById('btn-delete-selected');
    if (!btn) return;
    
    btn.disabled = AppState.selectedIds.size === 0;
    
    const span = btn.querySelector('span');
    if (span) {
        if (AppState.selectedIds.size > 0) {
            span.textContent = `Delete (${AppState.selectedIds.size})`;
        } else {
            span.textContent = 'Delete Selected';
        }
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ============================================
// Modal Management
// ============================================

function showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('active');
        // Focus first input if exists
        const firstInput = modal.querySelector('input:not([type="checkbox"]), textarea');
        if (firstInput) {
            setTimeout(() => firstInput.focus(), 100);
        }
    }
}

function hideModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
    }
}

function hideAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(modal => {
        modal.classList.remove('active');
    });
}

// ============================================
// Levels Modal Rendering
// ============================================

function renderLevelsModal() {
    const container = document.getElementById('modal-levels-list');
    if (!container) return;
    
    container.innerHTML = '';
    
    AppState.levels.forEach((level, index) => {
        const item = document.createElement('div');
        item.className = 'level-item';
        item.dataset.id = level.id;
        
        item.innerHTML = `
            <span class="level-item-order">${index + 1}</span>
            <span class="level-item-name">${escapeHtml(level.name)}</span>
            <div class="level-item-actions">
                <button class="level-item-btn delete" title="Remove Level">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>
        `;
        
        container.appendChild(item);
    });
    
    if (AppState.levels.length === 0) {
        container.innerHTML = '<p style="color: var(--text-muted); text-align: center; padding: var(--spacing-md);">No levels defined yet. Add your first level below.</p>';
    }
}

// ============================================
// Event Handlers Setup
// ============================================

function setupEventListeners() {
    // Tab switching
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
            switchTab(tab.dataset.tab);
        });
    });
    
    // Save Draft button
    const btnSaveDraft = document.getElementById('btn-save-draft');
    if (btnSaveDraft) {
        btnSaveDraft.addEventListener('click', saveAsDraft);
    }
    
    // Publish button
    const btnPublish = document.getElementById('btn-publish');
    if (btnPublish) {
        btnPublish.addEventListener('click', publishHierarchy);
    }
    
    // Edit button (to go back to editing mode)
    const btnEditHierarchy = document.getElementById('btn-edit-hierarchy');
    if (btnEditHierarchy) {
        btnEditHierarchy.addEventListener('click', editHierarchy);
    }
    
    // Reset button
    const btnReset = document.getElementById('btn-reset');
    if (btnReset) {
        btnReset.addEventListener('click', () => {
            showModal('reset-modal');
        });
    }
    
    // View toggle buttons
    document.querySelectorAll('.view-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const view = btn.dataset.view;
            AppState.currentView = view;
            
            // Update active state
            document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            renderAll();
        });
    });
    
    // Import/Export buttons
    const btnImport = document.getElementById('btn-import');
    if (btnImport) {
        btnImport.addEventListener('click', () => {
            // Create a hidden file input
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.addEventListener('change', (e) => {
                if (e.target.files.length > 0) {
                    importData(e.target.files[0]);
                }
            });
            input.click();
        });
    }
    
    const btnExport = document.getElementById('btn-export');
    if (btnExport) {
        btnExport.addEventListener('click', exportData);
    }
    
    // Add Entity button (header)
    document.getElementById('btn-add-entity').addEventListener('click', () => {
        if (AppState.levels.length === 0) {
            showToast('Please create levels first', 'warning');
            switchTab('levels');
            return;
        }
        // Switch to entities tab if not already there
        switchTab('entities');
        const entity = createEntity();
        renderTable();
        renderStats();
        // Focus the new row
        setTimeout(() => {
            const row = document.querySelector(`tr[data-id="${entity.id}"]`);
            if (row) {
                const entityCell = row.querySelector('[data-field="entity"]');
                if (entityCell && window.TableManager) {
                    TableManager.startEditing(entityCell);
                }
            }
        }, 50);
    });
    
    // Add Level button (in levels tab)
    const btnAddLevel = document.getElementById('btn-add-level');
    if (btnAddLevel) {
        btnAddLevel.addEventListener('click', () => {
            renderLevelsModal();
            showModal('levels-modal');
        });
    }
    
    // Levels table delete button (event delegation)
    const levelsTableBody = document.getElementById('levels-table-body');
    if (levelsTableBody) {
        levelsTableBody.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-level-id]');
            if (btn) {
                const levelId = btn.dataset.levelId;
                if (confirm('Delete this level? Entities using this level will also be removed.')) {
                    deleteLevel(levelId);
                    renderLevelsTable();
                    renderLevelFilter();
                    renderTable();
                    renderStats();
                    showToast('Level deleted', 'success');
                }
            }
        });
    }
    
    // Confirm reset
    const btnConfirmReset = document.getElementById('confirm-reset');
    if (btnConfirmReset) {
        btnConfirmReset.addEventListener('click', () => {
            clearStorage();
            hideModal('reset-modal');
            renderAll();
            showToast('All data has been reset', 'success');
        });
    }
    
    const cancelReset = document.getElementById('cancel-reset');
    if (cancelReset) {
        cancelReset.addEventListener('click', () => {
            hideModal('reset-modal');
        });
    }
    
    // Modal close buttons
    const closeLevelsModal = document.getElementById('close-levels-modal');
    if (closeLevelsModal) {
        closeLevelsModal.addEventListener('click', () => {
            hideModal('levels-modal');
        });
    }
    
    const closeResetModal = document.getElementById('close-reset-modal');
    if (closeResetModal) {
        closeResetModal.addEventListener('click', () => {
            hideModal('reset-modal');
        });
    }
    
    // Add level in modal
    const btnAddLevelModal = document.getElementById('btn-add-level-modal');
    const newLevelInput = document.getElementById('new-level-name');
    if (btnAddLevelModal && newLevelInput) {
        const handleAddLevel = () => {
            const name = newLevelInput.value.trim();
            if (name) {
                addLevel(name);
                newLevelInput.value = '';
                renderLevelsModal();
                renderLevelFilter();
                renderLevelsTable();
                // Also refresh entity table and stats since validation may have changed
                renderTable();
                renderStats();
                showToast(`Level "${name}" added`, 'success');
            }
        };
        
        btnAddLevelModal.addEventListener('click', handleAddLevel);
        newLevelInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                handleAddLevel();
            }
        });
    }
    
    const btnDeleteSelected = document.getElementById('btn-delete-selected');
    if (btnDeleteSelected) {
        btnDeleteSelected.addEventListener('click', () => {
            if (AppState.selectedIds.size > 0) {
                const count = AppState.selectedIds.size;
                deleteEntities(Array.from(AppState.selectedIds));
                renderTable();
                renderStats();
                showToast(`Deleted ${count} entities`, 'success');
            }
        });
    }
    
    // Filters
    document.getElementById('filter-issues').addEventListener('change', (e) => {
        AppState.filterIssuesOnly = e.target.checked;
        resetPagination();
        renderTable();
    });
    
    document.getElementById('filter-level').addEventListener('change', (e) => {
        AppState.filterLevel = e.target.value;
        resetPagination();
        renderTable();
    });
    
    document.getElementById('search-input').addEventListener('input', debounce((e) => {
        AppState.searchQuery = e.target.value;
        resetPagination();
        renderTable();
    }, 200));
    
    // Select all checkbox
    document.getElementById('select-all').addEventListener('change', (e) => {
        const filtered = getFilteredEntities();
        if (e.target.checked) {
            filtered.forEach(entity => AppState.selectedIds.add(entity.id));
        } else {
            filtered.forEach(entity => AppState.selectedIds.delete(entity.id));
        }
        renderTable();
        updateDeleteSelectedButton();
    });
    
    // Table row events (delegated)
    document.getElementById('table-body').addEventListener('click', (e) => {
        const row = e.target.closest('tr');
        if (!row || !row.dataset.id) return;
        
        const entityId = row.dataset.id;
        
        // Checkbox click
        if (e.target.classList.contains('row-checkbox')) {
            if (e.target.checked) {
                AppState.selectedIds.add(entityId);
            } else {
                AppState.selectedIds.delete(entityId);
            }
            row.classList.toggle('selected', e.target.checked);
            updateDeleteSelectedButton();
            return;
        }
        
        // Delete button
        if (e.target.closest('.btn-delete-row')) {
            deleteEntity(entityId);
            renderTable();
            renderStats();
            showToast('Entity deleted', 'success');
            return;
        }
    });
    
    // Sort headers
    document.querySelectorAll('.data-table th.sortable').forEach(th => {
        th.addEventListener('click', () => {
            setSort(th.dataset.column);
        });
    });
    
    // Close modal buttons
    document.querySelectorAll('.btn-close-modal').forEach(btn => {
        btn.addEventListener('click', () => {
            const modalId = btn.dataset.modal;
            hideModal(modalId);
        });
    });
    
    // Modal overlay click to close
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                hideModal(overlay.id);
            }
        });
    });
    
    // Levels modal events
    const levelsList = document.getElementById('modal-levels-list');
    if (levelsList) {
        levelsList.addEventListener('click', (e) => {
            if (e.target.closest('.btn-remove-level') || e.target.closest('.level-item-btn.delete')) {
                const item = e.target.closest('.level-item');
                if (item) {
                    const id = item.dataset.id;
                    deleteLevel(id);
                    renderLevelsModal();
                    renderLevelsTable();
                    renderLevelFilter();
                    // Also refresh entity table and stats since validation may have changed
                    renderTable();
                    renderStats();
                }
            }
        });
        
        levelsList.addEventListener('input', (e) => {
            if (e.target.classList.contains('level-name-input')) {
                const item = e.target.closest('.level-item');
                if (item) {
                    const id = item.dataset.id;
                    const level = AppState.levels.find(l => l.id === id);
                    if (level) {
                        level.name = e.target.value;
                    }
                }
            }
        });
    }
    
    const btnSaveLevels = document.getElementById('btn-save-levels');
    if (btnSaveLevels) {
        btnSaveLevels.addEventListener('click', () => {
        // Validate - remove empty levels
        AppState.levels = AppState.levels.filter(l => l.name.trim() !== '');
        
        if (AppState.levels.length === 0) {
            showToast('Please add at least one level', 'warning');
            return;
        }
        
            saveToStorage();
            setOnboardingComplete();
            hideModal('levels-modal');
            renderAll();
            showToast('Levels saved', 'success');
        });
    }
    
    // Start onboarding button
    const btnStartOnboarding = document.getElementById('btn-start-onboarding');
    if (btnStartOnboarding) {
        btnStartOnboarding.addEventListener('click', () => {
            if (window.OnboardingManager) {
                OnboardingManager.show();
            }
        });
    }
    
    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Escape to close modals
        if (e.key === 'Escape') {
            const visibleModal = document.querySelector('.modal-overlay[style*="flex"]');
            if (visibleModal) {
                hideModal(visibleModal.id);
            }
        }
    });
}

// ============================================
// Initialization
// ============================================

function init() {
    loadFromStorage();
    setupEventListeners();
    renderAll();
    
    // Check if we should show onboarding
    if (!hasCompletedOnboarding() && AppState.levels.length === 0) {
        // Show onboarding after a brief delay
        setTimeout(() => {
            if (window.OnboardingManager) {
                OnboardingManager.show();
            }
        }, 300);
    }
}

// Start the app when DOM is ready
document.addEventListener('DOMContentLoaded', init);

// Export for other modules
window.AppState = AppState;
window.showToast = showToast;
window.showModal = showModal;
window.hideModal = hideModal;
window.renderTable = renderTable;
window.renderAll = renderAll;
window.renderStats = renderStats;
window.renderLevelsTable = renderLevelsTable;
window.renderTreeView = renderTreeView;
window.switchTab = switchTab;
window.switchView = switchView;
window.getEntityStatus = getEntityStatus;
window.getMissingFields = getMissingFields;
window.validateEntity = validateEntity;
window.getFieldError = getFieldError;
window.getFilteredEntities = getFilteredEntities;
window.createEntity = createEntity;
window.updateEntity = updateEntity;
window.deleteEntity = deleteEntity;
window.deleteEntities = deleteEntities;
window.saveToStorage = saveToStorage;
window.saveAsDraft = saveAsDraft;
window.publishHierarchy = publishHierarchy;
window.editHierarchy = editHierarchy;
window.setOnboardingComplete = setOnboardingComplete;
window.addLevel = addLevel;
window.parsePasteData = parsePasteData;
window.bulkCreateEntities = bulkCreateEntities;
window.createEntityBatch = createEntityBatch;
window.createEntityBatchLightweight = createEntityBatchLightweight;
window.parseExcelDate = parseExcelDate;
window.saveToStorageSafe = saveToStorageSafe;
window.escapeHtml = escapeHtml;
window.updateDeleteSelectedButton = updateDeleteSelectedButton;

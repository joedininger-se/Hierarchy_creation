/**
 * Hierarchy Builder - Table Manager
 * Excel-like functionality: paste directly into table, inline edit, keyboard nav, multi-select, drag-fill
 */

const TableManager = (function() {
    // ============================================
    // State
    // ============================================
    
    let currentCell = null;
    let editingCell = null;
    let selectionStart = null;
    let isDragging = false;
    let dragStartCell = null;
    
    // ============================================
    // Cell Navigation
    // ============================================
    
    function getCellPosition(cell) {
        const row = cell.closest('tr');
        const rows = Array.from(document.querySelectorAll('#table-body tr[data-id]'));
        const rowIndex = rows.indexOf(row);
        
        const cells = Array.from(row.querySelectorAll('td.editable'));
        const colIndex = cells.indexOf(cell);
        
        return { rowIndex, colIndex, row, cell };
    }
    
    function getCellAt(rowIndex, colIndex) {
        const rows = document.querySelectorAll('#table-body tr[data-id]');
        if (rowIndex < 0 || rowIndex >= rows.length) return null;
        
        const row = rows[rowIndex];
        const cells = row.querySelectorAll('td.editable');
        if (colIndex < 0 || colIndex >= cells.length) return null;
        
        return cells[colIndex];
    }
    
    function focusCell(cell) {
        if (!cell) return;
        
        // Remove focus from previous cell
        if (currentCell) {
            currentCell.classList.remove('focused');
        }
        
        currentCell = cell;
        cell.classList.add('focused');
        cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    
    function navigateCell(direction) {
        if (!currentCell) {
            // Focus first editable cell
            const firstCell = document.querySelector('#table-body td.editable');
            if (firstCell) focusCell(firstCell);
            return;
        }
        
        const pos = getCellPosition(currentCell);
        let newRow = pos.rowIndex;
        let newCol = pos.colIndex;
        
        switch (direction) {
            case 'up':
                newRow--;
                break;
            case 'down':
                newRow++;
                break;
            case 'left':
                newCol--;
                break;
            case 'right':
                newCol++;
                break;
        }
        
        const newCell = getCellAt(newRow, newCol);
        if (newCell) {
            focusCell(newCell);
        }
    }
    
    // ============================================
    // Inline Editing
    // ============================================
    
    function startEditing(cell) {
        if (editingCell) {
            finishEditing();
        }
        
        const row = cell.closest('tr');
        const entityId = row.dataset.id;
        const field = cell.dataset.field;
        const entity = AppState.entities.find(e => e.id === entityId);
        
        if (!entity) return;
        
        editingCell = cell;
        cell.classList.add('editing');
        row.classList.add('editing');
        
        if (field === 'level') {
            // Dropdown for level
            const select = document.createElement('select');
            
            const emptyOption = document.createElement('option');
            emptyOption.value = '';
            emptyOption.textContent = '-- Select Level --';
            select.appendChild(emptyOption);
            
            AppState.levels.forEach(level => {
                const option = document.createElement('option');
                option.value = level.name;
                option.textContent = level.name;
                if (level.name.toLowerCase() === (entity.level || '').toLowerCase()) {
                    option.selected = true;
                }
                select.appendChild(option);
            });
            
            cell.innerHTML = '';
            cell.appendChild(select);
            select.focus();
            
            select.addEventListener('change', () => {
                finishEditing(select.value);
            });
            
            select.addEventListener('blur', () => {
                finishEditing(select.value);
            });
            
            select.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    finishEditing(null, true);
                } else if (e.key === 'Enter') {
                    finishEditing(select.value);
                } else if (e.key === 'Tab') {
                    e.preventDefault();
                    finishEditing(select.value);
                    navigateCell(e.shiftKey ? 'left' : 'right');
                    if (currentCell) {
                        startEditing(currentCell);
                    }
                }
            });
            
        } else if (field === 'entityType') {
            // Dropdown for entity type
            const select = document.createElement('select');
            
            const emptyOption = document.createElement('option');
            emptyOption.value = '';
            emptyOption.textContent = '-- Select Type --';
            select.appendChild(emptyOption);
            
            ['General', 'Location'].forEach(type => {
                const option = document.createElement('option');
                option.value = type;
                option.textContent = type;
                if (type.toLowerCase() === (entity.entityType || '').toLowerCase()) {
                    option.selected = true;
                }
                select.appendChild(option);
            });
            
            cell.innerHTML = '';
            cell.appendChild(select);
            select.focus();
            
            select.addEventListener('change', () => {
                finishEditing(select.value);
            });
            
            select.addEventListener('blur', () => {
                finishEditing(select.value);
            });
            
            select.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    finishEditing(null, true);
                } else if (e.key === 'Enter') {
                    finishEditing(select.value);
                } else if (e.key === 'Tab') {
                    e.preventDefault();
                    finishEditing(select.value);
                    navigateCell(e.shiftKey ? 'left' : 'right');
                    if (currentCell) {
                        startEditing(currentCell);
                    }
                }
            });
            
        } else {
            // Text input for parent, entity, entityId
            const input = document.createElement('input');
            input.type = 'text';
            input.value = entity[field] || '';
            
            cell.innerHTML = '';
            cell.appendChild(input);
            input.focus();
            input.select();
            
            input.addEventListener('blur', () => {
                finishEditing(input.value);
            });
            
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    finishEditing(null, true);
                } else if (e.key === 'Enter') {
                    finishEditing(input.value);
                    // Move to next row
                    navigateCell('down');
                    if (currentCell) {
                        startEditing(currentCell);
                    }
                } else if (e.key === 'Tab') {
                    e.preventDefault();
                    finishEditing(input.value);
                    navigateCell(e.shiftKey ? 'left' : 'right');
                    if (currentCell) {
                        startEditing(currentCell);
                    }
                }
            });
        }
    }
    
    function finishEditing(value, cancelled = false) {
        if (!editingCell) return;
        
        const row = editingCell.closest('tr');
        const entityId = row.dataset.id;
        const field = editingCell.dataset.field;
        
        if (!cancelled && value !== null && value !== undefined) {
            updateEntity(entityId, { [field]: value });
        }
        
        editingCell.classList.remove('editing');
        row.classList.remove('editing');
        editingCell = null;
        
        renderTable();
        renderStats();
        
        // Re-focus the cell after render
        if (currentCell) {
            const newCell = document.querySelector(`tr[data-id="${entityId}"] td[data-field="${field}"]`);
            if (newCell) {
                focusCell(newCell);
            }
        }
    }
    
    // ============================================
    // Multi-Select
    // ============================================
    
    function handleRowSelect(row, event) {
        const entityId = row.dataset.id;
        const checkbox = row.querySelector('.row-checkbox');
        
        if (event.shiftKey && selectionStart) {
            // Range selection
            const rows = Array.from(document.querySelectorAll('#table-body tr[data-id]'));
            const startIndex = rows.findIndex(r => r.dataset.id === selectionStart);
            const endIndex = rows.indexOf(row);
            
            const start = Math.min(startIndex, endIndex);
            const end = Math.max(startIndex, endIndex);
            
            for (let i = start; i <= end; i++) {
                const r = rows[i];
                const id = r.dataset.id;
                AppState.selectedIds.add(id);
                r.classList.add('selected');
                const cb = r.querySelector('.row-checkbox');
                if (cb) cb.checked = true;
            }
        } else if (event.ctrlKey || event.metaKey) {
            // Toggle selection
            if (AppState.selectedIds.has(entityId)) {
                AppState.selectedIds.delete(entityId);
                row.classList.remove('selected');
                if (checkbox) checkbox.checked = false;
            } else {
                AppState.selectedIds.add(entityId);
                row.classList.add('selected');
                if (checkbox) checkbox.checked = true;
                selectionStart = entityId;
            }
        } else {
            // Single selection - clear others first
            AppState.selectedIds.clear();
            document.querySelectorAll('#table-body tr.selected').forEach(r => {
                r.classList.remove('selected');
                const cb = r.querySelector('.row-checkbox');
                if (cb) cb.checked = false;
            });
            
            AppState.selectedIds.add(entityId);
            row.classList.add('selected');
            if (checkbox) checkbox.checked = true;
            selectionStart = entityId;
        }
        
        window.updateDeleteSelectedButton?.();
    }
    
    function clearSelection() {
        AppState.selectedIds.clear();
        document.querySelectorAll('#table-body tr.selected').forEach(r => {
            r.classList.remove('selected');
            const cb = r.querySelector('.row-checkbox');
            if (cb) cb.checked = false;
        });
        selectionStart = null;
        window.updateDeleteSelectedButton?.();
    }
    
    // ============================================
    // Copy/Paste - Direct into table
    // ============================================
    
    function handlePaste(event) {
        // Check if we're in an input/textarea that should handle paste normally
        if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') {
            // If it's in a modal, let default behavior handle it
            if (event.target.closest('.modal') || event.target.closest('.onboarding-card')) {
                return;
            }
            // If it's an editing cell in the table, let default behavior handle it
            if (event.target.closest('td.editing')) {
                return; // Let the input handle the paste
            }
            // If it's the search box or filter inputs, let default behavior handle it
            if (event.target.id === 'search-entities' || event.target.closest('.filter-section') || event.target.closest('.toolbar')) {
                return;
            }
        }
        
        // Check if levels are set up
        if (AppState.levels.length === 0) {
            showToast('Please set up hierarchy levels first', 'warning');
            return;
        }
        
        const clipboardData = event.clipboardData || window.clipboardData;
        const pastedText = clipboardData.getData('text');
        
        if (!pastedText.trim()) {
            return;
        }
        
        // Check if this looks like single-cell data (no tabs, or just one value)
        const lines = pastedText.split('\n').filter(l => l.trim());
        const firstLineValues = lines[0]?.split('\t') || [];
        const isSingleValue = lines.length === 1 && firstLineValues.length === 1;
        const isSingleColumn = lines.every(line => !line.includes('\t')); // All lines have no tabs = single column
        
        // If a cell is focused (but not editing), handle paste into existing rows
        if (currentCell && !editingCell) {
            event.preventDefault();
            
            const row = currentCell.closest('tr');
            const entityId = row?.dataset.id;
            const field = currentCell.dataset.field;
            
            if (entityId && field) {
                // For single value, just update that one cell
                if (isSingleValue) {
                    const singleValue = firstLineValues[0]?.trim() || '';
                    updateEntity(entityId, { [field]: singleValue });
                    renderTable();
                    renderStats();
                    
                    // Re-focus the cell
                    setTimeout(() => {
                        const newCell = document.querySelector(`tr[data-id="${entityId}"] td[data-field="${field}"]`);
                        if (newCell) {
                            focusCell(newCell);
                        }
                    }, 10);
                    
                    showToast(`Pasted "${singleValue}" into ${field}`, 'success');
                    return;
                }
                
                // For multiple rows, update existing entities starting from focused row
                if (lines.length > 1) {
                    const allRows = Array.from(document.querySelectorAll('#table-body tr[data-id]'));
                    const startRowIndex = allRows.findIndex(r => r.dataset.id === entityId);
                    
                    if (startRowIndex >= 0) {
                        // Column order for mapping
                        const columnOrder = ['parent', 'entity', 'entityId', 'level', 'entityType', 
                                            'openDate', 'buildingType', 'floorArea', 'leaseType', 
                                            'country', 'address', 'city', 'state', 'postalCode', 
                                            'operationalControl', 'entityCategory'];
                        const startColIndex = columnOrder.indexOf(field);
                        
                        let updatedCount = 0;
                        
                        for (let i = 0; i < lines.length && (startRowIndex + i) < allRows.length; i++) {
                            const targetRow = allRows[startRowIndex + i];
                            const targetEntityId = targetRow.dataset.id;
                            const values = lines[i].split('\t');
                            
                            if (targetEntityId) {
                                const updates = {};
                                
                                // Map each pasted column to the appropriate field
                                for (let j = 0; j < values.length; j++) {
                                    const colIdx = startColIndex + j;
                                    if (colIdx < columnOrder.length) {
                                        const fieldName = columnOrder[colIdx];
                                        const value = values[j]?.trim() || '';
                                        if (value) {
                                            updates[fieldName] = value;
                                        }
                                    }
                                }
                                
                                if (Object.keys(updates).length > 0) {
                                    updateEntity(targetEntityId, updates);
                                    updatedCount++;
                                }
                            }
                        }
                        
                        renderTable();
                        renderStats();
                        
                        // Re-focus the original cell
                        setTimeout(() => {
                            const newCell = document.querySelector(`tr[data-id="${entityId}"] td[data-field="${field}"]`);
                            if (newCell) {
                                focusCell(newCell);
                            }
                        }, 10);
                        
                        const colCount = firstLineValues.length;
                        showToast(`Updated ${updatedCount} rows × ${colCount} column${colCount > 1 ? 's' : ''}`, 'success');
                        return;
                    }
                }
            }
        }
        
        // If it's a single value with no focused cell, show a message
        if (isSingleValue && !currentCell) {
            showToast('Click on a cell first, then paste to update that cell', 'warning');
            return;
        }
        
        // Bulk paste - multiple rows
        event.preventDefault();
        
        console.log('Raw pasted text:', pastedText);
        
        // Determine the starting column based on the focused cell
        let startColumnIndex = 0; // Default to Parent (column 0)
        const columnOrder = ['parent', 'entity', 'entityId', 'level', 'entityType', 
                            'openDate', 'buildingType', 'floorArea', 'leaseType', 
                            'country', 'address', 'city', 'state', 'postalCode', 
                            'operationalControl', 'entityCategory'];
        
        if (currentCell) {
            const focusedField = currentCell.dataset.field;
            const colIndex = columnOrder.indexOf(focusedField);
            if (colIndex >= 0) {
                startColumnIndex = colIndex;
                console.log('Starting paste from column:', focusedField, 'index:', startColumnIndex);
            }
        }
        
        // Parse the pasted data with the starting column offset
        const parsed = parsePasteData(pastedText, startColumnIndex);
        
        console.log('Parsed data:', parsed);
        
        if (parsed.length > 0) {
            // Use chunked processing for large datasets (> 100 rows)
            if (parsed.length > 100) {
                handleLargePaste(parsed);
            } else {
                // Small dataset - process immediately
                const created = bulkCreateEntities(parsed);
                console.log('Created entities:', created);
                renderAll();
                
                // Show more detailed feedback
                const active = created.filter(e => getEntityStatus(e) === 'active').length;
                const draft = created.length - active;
                
                if (draft > 0) {
                    showToast(`Pasted ${parsed.length} rows (${active} complete, ${draft} need attention)`, 'warning');
                } else {
                    showToast(`Pasted ${parsed.length} entities`, 'success');
                }
            }
        } else {
            showToast('No data to paste. Make sure your data has at least an Entity name.', 'warning');
        }
    }
    
    // Handle large paste operations with progress feedback
    async function handleLargePaste(parsed) {
        const totalRows = parsed.length;
        
        // Warn user about very large datasets
        if (totalRows > 7000) {
            showToast(`Importing ${totalRows.toLocaleString()} rows... This may take a minute.`, 'info');
        } else {
            showToast(`Importing ${totalRows.toLocaleString()} rows... Please wait.`, 'info');
        }
        
        // Show progress overlay
        showProgressOverlay(totalRows);
        
        try {
            // Chunk size is now auto-adjusted based on dataset size
            const result = await bulkCreateEntitiesChunked(parsed, 200, (chunk, totalChunks, processed, total) => {
                updateProgressOverlay(processed, total);
            });
            
            // Clear the parsed data to free memory
            parsed.length = 0;
            
            // Hide progress and render
            hideProgressOverlay();
            
            // For very large datasets, delay render slightly to let memory settle
            if (totalRows > 5000) {
                await new Promise(resolve => setTimeout(resolve, 200));
            }
            
            renderAll();
            
            // Show completion message
            const importedCount = result.count || totalRows;
            showToast(`Imported ${importedCount.toLocaleString()} entities. Check status in table.`, 'success');
            
        } catch (error) {
            hideProgressOverlay();
            showToast('Error importing data: ' + error.message, 'error');
            console.error('Import error:', error);
        }
    }
    
    function showProgressOverlay(total) {
        // Create overlay if it doesn't exist
        let overlay = document.getElementById('import-progress-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'import-progress-overlay';
            overlay.innerHTML = `
                <div class="progress-content">
                    <div class="progress-spinner"></div>
                    <div class="progress-text">Importing data...</div>
                    <div class="progress-bar-container">
                        <div class="progress-bar-fill"></div>
                    </div>
                    <div class="progress-count">0 / ${total.toLocaleString()}</div>
                </div>
            `;
            document.body.appendChild(overlay);
        } else {
            overlay.querySelector('.progress-count').textContent = `0 / ${total.toLocaleString()}`;
            overlay.querySelector('.progress-bar-fill').style.width = '0%';
        }
        overlay.style.display = 'flex';
    }
    
    function updateProgressOverlay(processed, total) {
        const overlay = document.getElementById('import-progress-overlay');
        if (overlay) {
            const percent = Math.round((processed / total) * 100);
            overlay.querySelector('.progress-bar-fill').style.width = percent + '%';
            overlay.querySelector('.progress-count').textContent = `${processed.toLocaleString()} / ${total.toLocaleString()}`;
        }
    }
    
    function hideProgressOverlay() {
        const overlay = document.getElementById('import-progress-overlay');
        if (overlay) {
            overlay.style.display = 'none';
        }
    }
    
    function handleCopy(event) {
        if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') {
            return;
        }
        
        if (AppState.selectedIds.size === 0) return;
        
        event.preventDefault();
        
        const selected = AppState.entities.filter(e => AppState.selectedIds.has(e.id));
        // Copy in same column order: Parent, Entity, ID, Level
        const lines = selected.map(entity => {
            return [
                entity.parent || '',
                entity.entity || '',
                entity.entityId || '',
                entity.level || ''
            ].join('\t');
        });
        
        const text = lines.join('\n');
        event.clipboardData.setData('text/plain', text);
        
        showToast(`Copied ${selected.length} entities`, 'success');
    }
    
    // ============================================
    // Drag Fill
    // ============================================
    
    function setupDragFill(cell) {
        // Create drag handle
        const handle = document.createElement('div');
        handle.className = 'drag-handle';
        cell.appendChild(handle);
        
        handle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            isDragging = true;
            dragStartCell = cell;
            document.body.style.cursor = 'crosshair';
        });
    }
    
    function handleDragOver(cell) {
        if (!isDragging || !dragStartCell) return;
        
        const startPos = getCellPosition(dragStartCell);
        const currentPos = getCellPosition(cell);
        
        // Clear previous selection highlight
        document.querySelectorAll('td.in-selection').forEach(c => {
            c.classList.remove('in-selection');
        });
        
        // Highlight cells in range
        const startRow = Math.min(startPos.rowIndex, currentPos.rowIndex);
        const endRow = Math.max(startPos.rowIndex, currentPos.rowIndex);
        
        for (let r = startRow; r <= endRow; r++) {
            const targetCell = getCellAt(r, startPos.colIndex);
            if (targetCell) {
                targetCell.classList.add('in-selection');
            }
        }
    }
    
    function handleDragEnd(event) {
        if (!isDragging || !dragStartCell) {
            isDragging = false;
            dragStartCell = null;
            return;
        }
        
        const endCell = event.target.closest('td.editable');
        if (!endCell) {
            cleanup();
            return;
        }
        
        const startPos = getCellPosition(dragStartCell);
        const endPos = getCellPosition(endCell);
        
        // Get the value to fill
        const startRow = dragStartCell.closest('tr');
        const startEntityId = startRow.dataset.id;
        const field = dragStartCell.dataset.field;
        const sourceEntity = AppState.entities.find(e => e.id === startEntityId);
        
        if (!sourceEntity) {
            cleanup();
            return;
        }
        
        const sourceValue = sourceEntity[field];
        
        // Fill cells
        const minRow = Math.min(startPos.rowIndex, endPos.rowIndex);
        const maxRow = Math.max(startPos.rowIndex, endPos.rowIndex);
        
        for (let r = minRow; r <= maxRow; r++) {
            if (r === startPos.rowIndex) continue; // Skip source cell
            
            const targetCell = getCellAt(r, startPos.colIndex);
            if (targetCell) {
                const targetRow = targetCell.closest('tr');
                const targetEntityId = targetRow.dataset.id;
                updateEntity(targetEntityId, { [field]: sourceValue });
            }
        }
        
        cleanup();
        renderTable();
        renderStats();
        showToast('Filled cells', 'success');
        
        function cleanup() {
            isDragging = false;
            dragStartCell = null;
            document.body.style.cursor = '';
            document.querySelectorAll('td.in-selection').forEach(c => {
                c.classList.remove('in-selection');
            });
        }
    }
    
    // ============================================
    // Keyboard Navigation
    // ============================================
    
    function handleKeydown(event) {
        // Don't handle if in input/textarea (except for specific keys)
        const inInput = event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA';
        
        // Allow paste anywhere on the page when table is visible
        if (event.key === 'v' && (event.ctrlKey || event.metaKey)) {
            // Paste will be handled by the paste event
            return;
        }
        
        if (inInput && !['Escape', 'Tab', 'Enter'].includes(event.key)) {
            return;
        }
        
        // Arrow key navigation
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
            if (editingCell) return;
            
            event.preventDefault();
            const direction = event.key.replace('Arrow', '').toLowerCase();
            navigateCell(direction);
        }
        
        // Enter or F2 to edit (F2 is standard Excel shortcut)
        if ((event.key === 'Enter' || event.key === 'F2') && currentCell && !editingCell && !inInput) {
            event.preventDefault();
            startEditing(currentCell);
        }
        
        // Start typing to edit (like Excel)
        if (currentCell && !editingCell && !inInput && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            startEditing(currentCell);
            // The character will be typed into the input
        }
        
        // Tab navigation
        if (event.key === 'Tab' && currentCell && !editingCell) {
            event.preventDefault();
            navigateCell(event.shiftKey ? 'left' : 'right');
        }
        
        // Delete selected
        if ((event.key === 'Delete' || event.key === 'Backspace') && !editingCell && !inInput) {
            if (AppState.selectedIds.size > 0) {
                event.preventDefault();
                const count = AppState.selectedIds.size;
                deleteEntities(Array.from(AppState.selectedIds));
                renderTable();
                renderStats();
                showToast(`Deleted ${count} entities`, 'success');
            }
        }
        
        // Ctrl+A to select all
        if (event.key === 'a' && (event.ctrlKey || event.metaKey) && !inInput) {
            event.preventDefault();
            const filtered = getFilteredEntities();
            filtered.forEach(entity => AppState.selectedIds.add(entity.id));
            renderTable();
            window.updateDeleteSelectedButton?.();
        }
        
        // F2 to edit (like Excel)
        if (event.key === 'F2' && currentCell && !editingCell) {
            event.preventDefault();
            startEditing(currentCell);
        }
    }
    
    // ============================================
    // Event Setup
    // ============================================
    
    function init() {
        const tableBody = document.getElementById('table-body');
        const table = document.getElementById('entities-table');
        
        if (!tableBody || !table) {
            console.warn('Table elements not found');
            return;
        }
        
        // Click on cells
        // Single click to focus cell
        tableBody.addEventListener('click', (e) => {
            const cell = e.target.closest('td.editable');
            const row = e.target.closest('tr[data-id]');
            
            if (cell) {
                focusCell(cell);
                // Make sure table has focus for keyboard events
                table.focus();
            } else if (row && !e.target.closest('.col-actions') && !e.target.closest('.col-checkbox')) {
                handleRowSelect(row, e);
            }
        });
        
        // Double-click to start editing
        tableBody.addEventListener('dblclick', (e) => {
            const cell = e.target.closest('td.editable');
            if (cell) {
                focusCell(cell);
                startEditing(cell);
            }
        });
        
        // Mouse move for drag fill
        tableBody.addEventListener('mousemove', (e) => {
            if (isDragging) {
                const cell = e.target.closest('td.editable');
                if (cell) {
                    handleDragOver(cell);
                }
            }
        });
        
        // Mouse up to end drag
        document.addEventListener('mouseup', handleDragEnd);
        
        // Keyboard
        document.addEventListener('keydown', handleKeydown);
        
        // Paste - listen on document to catch paste anywhere
        document.addEventListener('paste', handlePaste);
        
        // Copy
        document.addEventListener('copy', handleCopy);
        
        // Focus table on click
        table.addEventListener('click', () => {
            table.focus();
        });
        
        // Observer to add drag handles to focused cells
        const observer = new MutationObserver(() => {
            const focusedCell = document.querySelector('td.focused');
            if (focusedCell && !focusedCell.querySelector('.drag-handle')) {
                // Remove old handles
                document.querySelectorAll('.drag-handle').forEach(h => h.remove());
                setupDragFill(focusedCell);
            }
        });
        
        observer.observe(tableBody, { childList: true, subtree: true, attributes: true });
    }
    
    // ============================================
    // Public API
    // ============================================
    
    return {
        init,
        focusCell,
        navigateCell,
        startEditing,
        finishEditing,
        clearSelection,
        getCurrentCell: () => currentCell
    };
})();

// Initialize when DOM ready
document.addEventListener('DOMContentLoaded', () => {
    TableManager.init();
});

// Export
window.TableManager = TableManager;

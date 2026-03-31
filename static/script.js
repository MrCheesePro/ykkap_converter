let fileQueue = [];
let currentConverting = false;
let activeConversions = new Map(); // Track active conversions with progress

const formatMap = {
    image: ['jpg', 'png', 'webp', 'pdf', 'ico'],
    video: ['mp3', 'mp4', 'mov', 'wav', 'avi'],
    doc: ['docx', 'pdf', 'md', 'html', 'txt'],
    archive: ['zip', 'rar', '7z', 'tar.gz']
};

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatTime(seconds) {
    if (seconds < 60) return `${Math.round(seconds)} seconds`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} sec`;
    return `${Math.floor(seconds / 3600)} hr ${Math.floor((seconds % 3600) / 60)} min`;
}

function getFileIcon(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    const icons = {
        'jpg': '🖼️', 'jpeg': '🖼️', 'png': '🖼️', 'gif': '🖼️', 'webp': '🖼️',
        'mp4': '🎬', 'mov': '🎬', 'avi': '🎬', 'mkv': '🎬',
        'mp3': '🎵', 'wav': '🎵', 'flac': '🎵',
        'pdf': '📄', 'doc': '📝', 'docx': '📝', 'txt': '📃', 'md': '📝',
        'zip': '📦', 'rar': '📦', '7z': '📦', 'tar': '📦'
    };
    return icons[ext] || '📄';
}

function updateFileList() {
    const fileListDiv = document.getElementById('fileList');
    
    if (fileQueue.length === 0) {
        fileListDiv.innerHTML = '<p class="empty-message">No files in queue. Click above to add files.</p>';
        document.getElementById('convertAllBtn').disabled = true;
        return;
    }
    
    fileListDiv.innerHTML = '';
    fileQueue.forEach((file, index) => {
        const progress = file.progress || 0;
        const timeRemaining = file.timeRemaining || null;
        
        const fileItem = document.createElement('div');
        fileItem.className = 'file-item';
        fileItem.id = `file-${index}`;
        fileItem.innerHTML = `
            <div class="file-row">
                <div class="file-icon">${getFileIcon(file.name)}</div>
                <div class="file-info">
                    <div class="file-name">${escapeHtml(file.name)}</div>
                    <div class="file-size">${formatFileSize(file.size)}</div>
                </div>
                <div class="file-controls-inline">
                    <div class="control-group-inline">
                        <div class="control-label">Category</div>
                        <select class="file-select" id="category-${index}" onchange="updateFileFormats(${index})" ${file.status === 'converting' ? 'disabled' : ''}>
                            <option value="image" ${file.category === 'image' ? 'selected' : ''}>📸 Image</option>
                            <option value="video" ${file.category === 'video' ? 'selected' : ''}>🎥 Video</option>
                            <option value="doc" ${file.category === 'doc' ? 'selected' : ''}>📄 Document</option>
                            <option value="archive" ${file.category === 'archive' ? 'selected' : ''}>📦 Archive</option>
                        </select>
                    </div>
                    <div class="control-group-inline">
                        <div class="control-label">Convert To</div>
                        <select class="file-select" id="format-${index}" ${file.status === 'converting' ? 'disabled' : ''}>
                            ${getFormatOptions(file.category, file.targetFormat)}
                        </select>
                    </div>
                    <div class="file-status ${file.status}">${file.status.toUpperCase()}</div>
                    <button class="convert-single-btn" onclick="convertSingleFile(${index})" ${file.status === 'converting' || file.status === 'completed' ? 'disabled' : ''}>
                        ${file.status === 'completed' ? '✓ Converted' : 'Convert This File'}
                    </button>
                    <button class="remove-file" onclick="removeFile(${index})" ${file.status === 'converting' ? 'disabled' : ''} title="Remove">✖</button>
                </div>
            </div>
            ${file.status === 'converting' ? `
            <div class="file-progress">
                <div class="progress-wrapper">
                    <div class="file-progress-bar" style="width: ${progress}%">${Math.round(progress)}%</div>
                </div>
                <div class="progress-time">${timeRemaining ? `~${formatTime(timeRemaining)} remaining` : 'Starting...'}</div>
            </div>
            ` : ''}
        `;
        fileListDiv.appendChild(fileItem);
    });
    
    document.getElementById('convertAllBtn').disabled = currentConverting;
}

function getFormatOptions(category, selectedFormat) {
    const formats = formatMap[category] || formatMap.image;
    return formats.map(fmt => 
        `<option value="${fmt}" ${selectedFormat === fmt ? 'selected' : ''}>${fmt.toUpperCase()}</option>`
    ).join('');
}

function updateFileFormats(index) {
    const categorySelect = document.getElementById(`category-${index}`);
    const formatSelect = document.getElementById(`format-${index}`);
    const category = categorySelect.value;
    const formats = formatMap[category];
    
    // Update file object
    fileQueue[index].category = category;
    
    // Update format dropdown
    formatSelect.innerHTML = formats.map(fmt => 
        `<option value="${fmt}">${fmt.toUpperCase()}</option>`
    ).join('');
    
    // Set to first format if current format not available
    if (!formats.includes(fileQueue[index].targetFormat)) {
        formatSelect.value = formats[0];
        fileQueue[index].targetFormat = formats[0];
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function removeFile(index) {
    // Remove file without confirmation popup
    if (!currentConverting && fileQueue[index].status !== 'converting') {
        fileQueue.splice(index, 1);
        updateFileList();
    } else if (fileQueue[index].status === 'converting') {
        alert('Cannot remove file while conversion is in progress');
    }
}

function addFiles(files) {
    let addedCount = 0;
    for (let file of files) {
        // Check if file already exists in queue
        if (!fileQueue.some(f => f.name === file.name && f.size === file.size)) {
            const fileExt = file.name.split('.').pop().toLowerCase();
            let defaultCategory = 'image';
            let defaultFormat = 'jpg';
            
            // Guess default category based on file extension
            if (['mp4', 'mov', 'avi', 'mkv', 'mp3', 'wav'].includes(fileExt)) {
                defaultCategory = 'video';
                defaultFormat = fileExt === 'mp3' ? 'mp3' : 'mp4';
            } else if (['pdf', 'doc', 'docx', 'txt', 'md'].includes(fileExt)) {
                defaultCategory = 'doc';
                defaultFormat = fileExt === 'pdf' ? 'pdf' : 'docx';
            } else if (['zip', 'rar', '7z', 'tar'].includes(fileExt)) {
                defaultCategory = 'archive';
                defaultFormat = 'zip';
            }
            
            fileQueue.push({
                id: Date.now() + Math.random(),
                name: file.name,
                size: file.size,
                file: file,
                status: 'pending',
                category: defaultCategory,
                targetFormat: defaultFormat,
                progress: 0,
                timeRemaining: null,
                startTime: null
            });
            addedCount++;
        }
    }
    
    if (addedCount > 0) {
        updateFileList();
        showNotification(`Added ${addedCount} file(s) to queue`, 'success');
    } else if (files.length > 0) {
        showNotification('Files already in queue', 'info');
    }
}

function showNotification(message, type) {
    console.log(message);
    // You could add toast notifications here
}

async function convertFile(fileObj, onProgress) {
    const formData = new FormData();
    formData.append('file', fileObj.file);
    formData.append('category', fileObj.category);
    formData.append('format', fileObj.targetFormat);
    
    try {
        // Simulate progress for better UX
        let progress = 0;
        const startTime = Date.now();
        
        // Simulate progress updates (since actual progress isn't coming from server)
        const progressInterval = setInterval(() => {
            if (progress < 90) {
                progress += Math.random() * 10;
                progress = Math.min(progress, 90);
                const elapsed = (Date.now() - startTime) / 1000;
                const estimatedTotal = elapsed / (progress / 100);
                const remaining = Math.max(0, estimatedTotal - elapsed);
                onProgress(progress, remaining);
            }
        }, 500);
        
        const response = await fetch('/convert', {
            method: 'POST',
            body: formData
        });
        
        clearInterval(progressInterval);
        
        if (response.ok) {
            onProgress(100, 0);
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const originalName = fileObj.name;
            const baseName = originalName.substring(0, originalName.lastIndexOf('.'));
            const extension = fileObj.targetFormat;
            a.download = `${baseName}_converted.${extension}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            return { success: true };
        } else {
            const error = await response.text();
            return { success: false, error: error };
        }
    } catch (error) {
        return { success: false, error: error.message };
    }
}

async function convertSingleFile(index) {
    if (currentConverting) {
        alert('Another conversion is in progress. Please wait.');
        return;
    }
    
    const fileObj = fileQueue[index];
    
    if (fileObj.status === 'converting') {
        alert('This file is already being converted');
        return;
    }
    
    if (fileObj.status === 'completed') {
        alert('This file has already been converted');
        return;
    }
    
    // Update category and format from current UI values
    const categorySelect = document.getElementById(`category-${index}`);
    const formatSelect = document.getElementById(`format-${index}`);
    
    if (categorySelect && formatSelect) {
        fileObj.category = categorySelect.value;
        fileObj.targetFormat = formatSelect.value;
    }
    
    currentConverting = true;
    fileObj.status = 'converting';
    fileObj.progress = 0;
    fileObj.startTime = Date.now();
    updateFileList();
    
    const result = await convertFile(fileObj, (progress, timeRemaining) => {
        fileObj.progress = progress;
        fileObj.timeRemaining = timeRemaining;
        updateFileList();
    });
    
    if (result.success) {
        fileObj.status = 'completed';
        fileObj.progress = 100;
        showNotification(`Successfully converted ${fileObj.name}`, 'success');
    } else {
        fileObj.status = 'error';
        fileObj.progress = 0;
        showNotification(`Error converting ${fileObj.name}: ${result.error}`, 'error');
    }
    
    updateFileList();
    currentConverting = false;
}

async function convertAllFiles() {
    if (fileQueue.length === 0) {
        alert('Please add files to convert');
        return;
    }
    
    if (currentConverting) {
        alert('Conversion already in progress');
        return;
    }
    
    // Update all file settings from current UI
    fileQueue.forEach((file, index) => {
        const categorySelect = document.getElementById(`category-${index}`);
        const formatSelect = document.getElementById(`format-${index}`);
        
        if (categorySelect && formatSelect && file.status !== 'completed') {
            file.category = categorySelect.value;
            file.targetFormat = formatSelect.value;
        }
    });
    
    currentConverting = true;
    document.getElementById('convertAllBtn').disabled = true;
    const progressContainer = document.getElementById('progressContainer');
    const progressBar = document.getElementById('progressBar');
    const progressDetails = document.getElementById('progressDetails');
    const timeEstimate = document.getElementById('timeEstimate');
    progressContainer.style.display = 'block';
    
    let completed = 0;
    let errors = 0;
    const startTime = Date.now();
    
    for (let i = 0; i < fileQueue.length; i++) {
        const fileObj = fileQueue[i];
        
        if (fileObj.status !== 'completed') {
            fileObj.status = 'converting';
            fileObj.progress = 0;
            fileObj.startTime = Date.now();
            updateFileList();
            
            progressBar.style.width = `${(i / fileQueue.length) * 100}%`;
            progressBar.textContent = `Converting ${i + 1}/${fileQueue.length}: ${fileObj.name}`;
            progressDetails.textContent = `Processing: ${fileObj.name}`;
            
            const result = await convertFile(fileObj, (progress, timeRemaining) => {
                fileObj.progress = progress;
                fileObj.timeRemaining = timeRemaining;
                updateFileList();
                
                // Update overall progress
                const overallProgress = ((i + (progress / 100)) / fileQueue.length) * 100;
                progressBar.style.width = `${overallProgress}%`;
                progressBar.textContent = `${Math.round(overallProgress)}% Complete`;
                
                // Update time estimate
                const elapsed = (Date.now() - startTime) / 1000;
                const estimatedTotal = elapsed / (overallProgress / 100);
                const remaining = Math.max(0, estimatedTotal - elapsed);
                timeEstimate.textContent = `Estimated time remaining: ${formatTime(remaining)}`;
            });
            
            if (result.success) {
                fileObj.status = 'completed';
                fileObj.progress = 100;
                completed++;
            } else {
                fileObj.status = 'error';
                fileObj.progress = 0;
                errors++;
                console.error(`Error converting ${fileObj.name}:`, result.error);
            }
        } else {
            completed++;
        }
        
        updateFileList();
        
        const overallProgress = ((i + 1) / fileQueue.length) * 100;
        progressBar.style.width = `${overallProgress}%`;
        progressBar.textContent = `${Math.round(overallProgress)}% Complete`;
        progressDetails.textContent = `${completed} successful, ${errors} errors`;
    }
    
    progressBar.textContent = `Conversion Complete! ${completed} successful, ${errors} failed`;
    progressDetails.textContent = `All done! ${completed} files converted successfully`;
    timeEstimate.textContent = '';
    
    setTimeout(() => {
        progressContainer.style.display = 'none';
    }, 5000);
    
    currentConverting = false;
    document.getElementById('convertAllBtn').disabled = false;
}

// Drag and drop functionality
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');

uploadArea.addEventListener('click', () => {
    fileInput.click();
});

uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('drag-over');
});

uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('drag-over');
});

uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('drag-over');
    const files = Array.from(e.dataTransfer.files);
    addFiles(files);
});

fileInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    addFiles(files);
    fileInput.value = ''; // Clear input so same files can be added again
});

// Convert all button
document.getElementById('convertAllBtn').addEventListener('click', convertAllFiles);
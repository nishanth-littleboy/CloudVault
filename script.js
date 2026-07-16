// Supabase Configuration
const supabaseUrl = "https://qekzvklcybzygfizzykm.supabase.co";
const supabaseKey = "sb_publishable_nTMgqNLzrSHeqSAj8CS6Vw_cQYGRdle";

// Initialize Supabase Client
const supabaseClient = supabase.createClient(supabaseUrl, supabaseKey);

// State Management
let uploadedFiles = [];
let authMode = "login"; // "login" or "signup"
let currentUserId = undefined;

// DOM Elements
const fileInput = document.getElementById("fileInput");
const uploadBtn = document.getElementById("uploadBtn");
const fileList = document.getElementById("fileList");
const searchInput = document.getElementById("searchInput");
const fileCount = document.getElementById("fileCount");
const uploadZone = document.getElementById("uploadZone");
const selectedFileInfo = document.getElementById("selectedFileInfo");

// Auth DOM Elements
const authContainer = document.getElementById("authContainer");
const dashboardGrid = document.getElementById("dashboardGrid");
const userProfile = document.getElementById("userProfile");
const userEmail = document.getElementById("userEmail");
const logoutBtn = document.getElementById("logoutBtn");
const tabLogin = document.getElementById("tabLogin");
const tabSignup = document.getElementById("tabSignup");
const authForm = document.getElementById("authForm");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const confirmPasswordGroup = document.getElementById("confirmPasswordGroup");
const authConfirmPassword = document.getElementById("authConfirmPassword");
const authAlert = document.getElementById("authAlert");
const authSubmitBtn = document.getElementById("authSubmitBtn");

// Filter & Sort DOM Elements
const fileTypeFilter = document.getElementById("fileTypeFilter");
const fileSort = document.getElementById("fileSort");

// Notification System (Phase 5)
function showNotification(message, type = "info") {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;

    let icon = "ℹ️";
    if (type === "success") icon = "✅";
    if (type === "error") icon = "❌";

    toast.innerHTML = `
        <span class="toast-icon">${icon}</span>
        <span class="toast-message">${message}</span>
    `;
    container.appendChild(toast);

    // Auto-remove after 4 seconds (matching CSS transitions)
    setTimeout(() => {
        toast.style.animation = "slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) reverse forwards";
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3700);
}

// Format File Size helper
function formatFileSize(bytes) {
    if (!bytes && bytes !== 0) return "Unknown size";
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

// Format Date helper
function formatUploadDate(isoString) {
    if (!isoString) return "Unknown date";
    const date = new Date(isoString);
    return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

// Map extensions to visual details (icons and colors)
function getFileTypeDetails(fileName) {
    const ext = fileName.split('.').pop().toLowerCase();
    let icon = "📄";
    let cssClass = "ext-other";
    let typeName = "File";

    const pdfTypes = ["pdf"];
    const imageTypes = ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp"];
    const videoTypes = ["mp4", "webm", "ogg", "mov", "avi", "mkv"];
    const audioTypes = ["mp3", "wav", "ogg", "m4a", "flac"];
    const docTypes = ["doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "rtf", "md"];
    const codeTypes = ["html", "css", "js", "ts", "json", "py", "sh", "java", "cpp", "c", "cs", "php", "go"];
    const archiveTypes = ["zip", "rar", "tar", "gz", "7z"];

    if (pdfTypes.includes(ext)) {
        icon = "📕";
        cssClass = "ext-pdf";
        typeName = "PDF Document";
    } else if (imageTypes.includes(ext)) {
        icon = "🖼️";
        cssClass = "ext-image";
        typeName = "Image File";
    } else if (videoTypes.includes(ext)) {
        icon = "🎥";
        cssClass = "ext-video";
        typeName = "Video File";
    } else if (audioTypes.includes(ext)) {
        icon = "🎵";
        cssClass = "ext-audio";
        typeName = "Audio File";
    } else if (docTypes.includes(ext)) {
        icon = "📝";
        cssClass = "ext-doc";
        typeName = "Document";
    } else if (codeTypes.includes(ext)) {
        icon = "💻";
        cssClass = "ext-code";
        typeName = "Code File";
    } else if (archiveTypes.includes(ext)) {
        icon = "📦";
        cssClass = "ext-archive";
        typeName = "Archive";
    }

    return { icon, cssClass, typeName, ext: ext.toUpperCase() };
}

// Show skeleton loading card block
function showSkeletonLoaders() {
    fileList.innerHTML = `
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
    `;
}

// Phase 5 — Get Current User
async function getCurrentUser() {
    try {
        const { data: { user }, error } = await supabaseClient.auth.getUser();
        if (error) throw error;
        return user;
    } catch (e) {
        console.error("Error getting user in getCurrentUser():", e);
        return null;
    }
}

// Phase 5 — Load user files (Sandboxed)
async function loadUserFiles() {
    if (!currentUserId) {
        uploadedFiles = [];
        processAndRenderFiles();
        return;
    }
    
    showSkeletonLoaders();
    
    try {
        const { data, error } = await supabaseClient
            .storage
            .from("files")
            .list(currentUserId);

        if (error) {
            throw error;
        }

        // Filter placeholders
        uploadedFiles = data.filter(file => 
            file.name !== "emptyFolderPlaceholder" && 
            file.name !== ".emptyFolderPlaceholder"
        );

        // Update Stats using the entire user file array
        updateDashboardStats(uploadedFiles);

        // Run render pipeline
        processAndRenderFiles();
    } catch (error) {
        console.error("Error loading files:", error);
        showNotification("Failed to fetch files from storage: " + error.message, "error");
        fileList.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon" style="color: var(--danger); opacity: 0.5;">⚠️</span>
                <h3>Connection Error</h3>
                <p>Could not retrieve files. Check your network or Supabase status.</p>
            </div>
        `;
    }
}

// Phase 5 & 8 — Update Dashboard Stats
function updateDashboardStats(files) {
    // 1. Total Files
    document.getElementById("statTotalFiles").textContent = files.length;

    // 2. Total Storage (sum of all file sizes from metadata)
    let totalBytes = 0;
    files.forEach(file => {
        totalBytes += file.metadata?.size || 0;
    });
    document.getElementById("statStorageUsed").textContent = formatFileSize(totalBytes);

    // 3. Recent Upload (file with the newest created_at)
    const recentUploadP = document.getElementById("statRecentUpload");
    if (files.length === 0) {
        recentUploadP.textContent = "No uploads yet";
        recentUploadP.title = "";
    } else {
        const sortedByNewest = [...files].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        const newestFile = sortedByNewest[0];
        const separatorIndex = newestFile.name.indexOf('_');
        const displayName = separatorIndex !== -1 ? newestFile.name.substring(separatorIndex + 1) : newestFile.name;
        const uploadDate = formatUploadDate(newestFile.created_at);
        recentUploadP.textContent = displayName;
        recentUploadP.title = `${displayName} (Uploaded ${uploadDate})`;
    }
}

// Phase 5 — Filter Files
function filterFiles(files) {
    const type = fileTypeFilter.value;
    if (type === "all") return files;

    const pdfTypes = ["pdf"];
    const imageTypes = ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp"];
    const videoTypes = ["mp4", "webm", "ogg", "mov", "avi", "mkv"];
    const audioTypes = ["mp3", "wav", "ogg", "m4a", "flac"];
    const docTypes = ["doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "rtf", "md"];
    const codeTypes = ["html", "css", "js", "ts", "json", "py", "sh", "java", "cpp", "c", "cs", "php", "go"];
    const archiveTypes = ["zip", "rar", "tar", "gz", "7z"];

    let allowedExts = [];
    if (type === "pdf") allowedExts = pdfTypes;
    else if (type === "image") allowedExts = imageTypes;
    else if (type === "video") allowedExts = videoTypes;
    else if (type === "audio") allowedExts = audioTypes;
    else if (type === "doc") allowedExts = docTypes;
    else if (type === "code") allowedExts = codeTypes;
    else if (type === "archive") allowedExts = archiveTypes;

    return files.filter(file => {
        const ext = file.name.split('.').pop().toLowerCase();
        return allowedExts.includes(ext);
    });
}

// Phase 5 — Sort Files
function sortFiles(files) {
    const criteria = fileSort.value;
    
    const getDisplayName = (fileName) => {
        const separatorIndex = fileName.indexOf('_');
        return separatorIndex !== -1 ? fileName.substring(separatorIndex + 1) : fileName;
    };

    return [...files].sort((a, b) => {
        if (criteria === "newest") {
            return new Date(b.created_at) - new Date(a.created_at);
        } else if (criteria === "oldest") {
            return new Date(a.created_at) - new Date(b.created_at);
        } else if (criteria === "name") {
            const nameA = getDisplayName(a.name).toLowerCase();
            const nameB = getDisplayName(b.name).toLowerCase();
            return nameA.localeCompare(nameB);
        } else if (criteria === "size") {
            const sizeA = a.metadata?.size || 0;
            const sizeB = b.metadata?.size || 0;
            return sizeB - sizeA;
        }
        return 0;
    });
}

// Phase 5 - Pipeline to process search, filter, sort and trigger render
function processAndRenderFiles() {
    let files = [...uploadedFiles];
    
    // 1. Apply Search
    const searchVal = searchInput.value.toLowerCase().trim();
    if (searchVal !== "") {
        files = files.filter(file => {
            const separatorIndex = file.name.indexOf('_');
            const displayName = separatorIndex !== -1 ? file.name.substring(separatorIndex + 1) : file.name;
            return displayName.toLowerCase().includes(searchVal);
        });
    }
    
    // 2. Apply Filtering
    files = filterFiles(files);
    
    // 3. Apply Sorting
    files = sortFiles(files);
    
    // 4. Render
    renderFiles(files);
}

// Phase 5 — Render file grid cards
function renderFiles(files) {
    fileList.innerHTML = "";
    fileCount.textContent = `${files.length} file${files.length !== 1 ? 's' : ''}`;

    if (files.length === 0) {
        fileList.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">📂</span>
                <h3>No files found</h3>
                <p>Upload a file or adjust your filters/search query.</p>
            </div>
        `;
        return;
    }

    files.forEach(file => {
        // Extract original file name (strip timestamp prefix if present)
        const separatorIndex = file.name.indexOf('_');
        const displayName = separatorIndex !== -1 ? file.name.substring(separatorIndex + 1) : file.name;

        // Get extension-based attributes
        const fileDetails = getFileTypeDetails(displayName);
        const fileSize = file.metadata ? formatFileSize(file.metadata.size) : "Unknown Size";
        const uploadDate = formatUploadDate(file.created_at);

        // Create card element
        const card = document.createElement("div");
        card.className = "file-card";
        card.innerHTML = `
            <div class="file-header">
                <div class="file-icon-wrapper ${fileDetails.cssClass}">
                    ${fileDetails.icon}
                </div>
                <div class="file-details">
                    <span class="file-name" title="${displayName}">${displayName}</span>
                    <div class="file-meta">
                        <span>${fileDetails.ext}</span>
                        <span class="dot-separator"></span>
                        <span>${fileSize}</span>
                        <span class="dot-separator"></span>
                        <span>${uploadDate}</span>
                    </div>
                </div>
            </div>
            <div class="file-actions">
                <button class="file-btn btn-download" title="Download File">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    Download
                </button>
                <button class="file-btn btn-delete" title="Delete File">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                    Delete
                </button>
            </div>
        `;

        // Action Handlers
        card.querySelector(".btn-download").addEventListener("click", () => downloadFile(file.name));
        card.querySelector(".btn-delete").addEventListener("click", () => deleteFile(file.name, displayName));

        fileList.appendChild(card);
    });
}

// Phase 5 & 6 — Upload file (with Phase 6 validation)
async function uploadFile() {
    if (!currentUserId) {
        showNotification("You must be logged in to upload files.", "error");
        return;
    }

    if (fileInput.files.length === 0) {
        showNotification("Please select a file first", "error");
        return;
    }

    const file = fileInput.files[0];

    // --- Phase 6: File Size Validation (max 10 MB) ---
    const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
    if (file.size > MAX_FILE_SIZE_BYTES) {
        showNotification("File is too large. Maximum allowed size is 10 MB.", "error");
        return;
    }

    // --- Phase 6: File Type Validation (allowlist) ---
    const ALLOWED_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "gif", "webp", "doc", "docx", "xls", "xlsx", "txt", "csv", "zip"];
    const fileExtension = file.name.split('.').pop().toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(fileExtension)) {
        showNotification("This file type is not supported. Allowed: PDF, JPG, PNG, GIF, WEBP, DOC, DOCX, XLS, XLSX, TXT, CSV, ZIP.", "error");
        return;
    }

    // --- Phase 6: Duplicate File Handling ---
    // Check if the user already has a file with the same original filename.
    // We compare against the display names (original names stripped of timestamp prefix).
    const isDuplicate = uploadedFiles.some(existingFile => {
        const sepIdx = existingFile.name.indexOf('_');
        const existingDisplayName = sepIdx !== -1 ? existingFile.name.substring(sepIdx + 1) : existingFile.name;
        return existingDisplayName.toLowerCase() === file.name.toLowerCase();
    });
    if (isDuplicate) {
        showNotification(`"${file.name}" already exists in your storage. Please rename the file or delete the existing one first.`, "error");
        return;
    }

    // Build a unique internal storage path using a timestamp prefix to prevent overwrites.
    // The display name shown in the UI strips this prefix (see renderFiles).
    const fileName = Date.now() + "_" + file.name;
    const filePath = currentUserId + "/" + fileName;

    // Loading State
    uploadBtn.disabled = true;
    uploadBtn.innerHTML = `<span class="spinner"></span> <span>Uploading...</span>`;

    try {
        const { data, error } = await supabaseClient
            .storage
            .from("files")
            .upload(filePath, file);

        if (error) {
            throw error;
        }

        showNotification("File uploaded successfully!", "success");
        
        // Reset File Info
        fileInput.value = "";
        selectedFileInfo.style.display = "none";
        
        // Refresh List (also updates dashboard stats)
        await loadUserFiles();
    } catch (error) {
        console.error("Error uploading file:", error);
        showNotification("Upload failed: " + error.message, "error");
    } finally {
        uploadBtn.disabled = false;
        uploadBtn.innerHTML = `<span>Upload File</span>`;
    }
}

// Phase 5 — Download file
async function downloadFile(fileName) {
    if (!currentUserId) {
        showNotification("You must be logged in to download files.", "error");
        return;
    }

    const originalName = fileName.substring(fileName.indexOf('_') + 1);
    const filePath = currentUserId + "/" + fileName;
    showNotification(`Starting download: ${originalName}`, "info");

    try {
        const { data, error } = await supabaseClient
            .storage
            .from("files")
            .download(filePath);

        if (error) {
            throw error;
        }

        // Trigger browser download via object URL
        const blob = data;
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.style.display = "none";
        a.href = url;
        a.download = originalName;
        document.body.appendChild(a);
        a.click();
        
        // Cleanup
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    } catch (error) {
        console.error("Error downloading file:", error);
        showNotification("Download failed: " + error.message, "error");
    }
}

// Phase 5 — Delete file
async function deleteFile(fileName, displayName) {
    if (!currentUserId) {
        showNotification("You must be logged in to delete files.", "error");
        return;
    }

    const confirmed = confirm(`Are you sure you want to permanently delete "${displayName}"?`);
    if (!confirmed) return;

    const filePath = currentUserId + "/" + fileName;

    try {
        const { data, error } = await supabaseClient
            .storage
            .from("files")
            .remove([filePath]);

        if (error) {
            throw error;
        }

        showNotification(`"${displayName}" was deleted successfully`, "success");
        await loadUserFiles();
    } catch (error) {
        console.error("Error deleting file:", error);
        showNotification("Delete failed: " + error.message, "error");
    }
}

// Phase 5 — Search files (Search term handler)
function searchFiles() {
    processAndRenderFiles();
}

// Drag & Drop interactive UI handlers
uploadZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadZone.style.borderColor = "var(--primary)";
    uploadZone.style.background = "rgba(56, 189, 248, 0.08)";
});

uploadZone.addEventListener("dragleave", () => {
    uploadZone.style.borderColor = "rgba(56, 189, 248, 0.3)";
    uploadZone.style.background = "rgba(15, 23, 42, 0.4)";
});

uploadZone.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadZone.style.borderColor = "rgba(56, 189, 248, 0.3)";
    uploadZone.style.background = "rgba(15, 23, 42, 0.4)";

    if (e.dataTransfer.files.length > 0) {
        fileInput.files = e.dataTransfer.files;
        updateSelectedFileInfo();
    }
});

// Update File Input Info box
function updateSelectedFileInfo() {
    if (fileInput.files.length > 0) {
        const file = fileInput.files[0];
        selectedFileInfo.querySelector(".selected-file-name").textContent = `Selected: ${file.name} (${formatFileSize(file.size)})`;
        selectedFileInfo.style.display = "flex";
    } else {
        selectedFileInfo.style.display = "none";
    }
}

// ==========================================================================
// Authentication Functions (Phase 3)
// ==========================================================================

// Handle Auth State Change
function handleAuthStateChange(session) {
    const userId = session?.user?.id || null;
    if (userId === currentUserId) {
        return;
    }
    currentUserId = userId;

    if (session) {
        // User logged in
        authContainer.style.display = "none";
        dashboardGrid.style.display = "grid";
        userProfile.style.display = "flex";
        userEmail.textContent = session.user.email;
        
        loadUserFiles();
    } else {
        // User logged out
        authContainer.style.display = "flex";
        dashboardGrid.style.display = "none";
        userProfile.style.display = "none";
        userEmail.textContent = "";
        fileList.innerHTML = "";
        fileCount.textContent = "0 files";
        uploadedFiles = [];
    }
}

// Toggle Auth Mode (Login vs Sign Up)
function setAuthMode(mode) {
    authMode = mode;
    clearAuthAlert();
    
    if (mode === "login") {
        tabLogin.classList.add("active");
        tabSignup.classList.remove("active");
        confirmPasswordGroup.style.display = "none";
        authConfirmPassword.removeAttribute("required");
        authSubmitBtn.querySelector("span").textContent = "Login";
        authForm.reset();
    } else {
        tabLogin.classList.remove("active");
        tabSignup.classList.add("active");
        confirmPasswordGroup.style.display = "flex";
        authConfirmPassword.setAttribute("required", "required");
        authSubmitBtn.querySelector("span").textContent = "Sign Up";
        authForm.reset();
    }
}

// Alert Message Helper
function showAuthAlert(message, type = "error") {
    authAlert.textContent = message;
    authAlert.className = `auth-alert auth-alert-${type}`;
    authAlert.style.display = "block";
}

function clearAuthAlert() {
    authAlert.textContent = "";
    authAlert.style.display = "none";
}

// Handle Auth Form Submission
async function handleAuthSubmit(e) {
    e.preventDefault();
    clearAuthAlert();
    
    const email = authEmail.value.trim();
    const password = authPassword.value;
    
    if (!email || !password) {
        showAuthAlert("Please fill in all required fields.");
        return;
    }
    
    // Loading State
    authSubmitBtn.disabled = true;
    const btnText = authSubmitBtn.querySelector("span");
    const originalText = btnText.textContent;
    btnText.innerHTML = `<span class="spinner" style="border-top-color: #0f172a; margin-right: 8px;"></span> Loading...`;
    
    try {
        if (authMode === "login") {
            const { data, error } = await supabaseClient.auth.signInWithPassword({
                email,
                password
            });
            if (error) throw error;
            showNotification("Logged in successfully!", "success");
        } else {
            const confirmPassword = authConfirmPassword.value;
            if (password !== confirmPassword) {
                showAuthAlert("Passwords do not match.");
                authSubmitBtn.disabled = false;
                btnText.textContent = originalText;
                return;
            }
            
            const { data, error } = await supabaseClient.auth.signUp({
                email,
                password
            });
            if (error) throw error;
            
            // Check if user is auto-confirmed or needs email confirmation
            if (data.session) {
                showNotification("Account created and logged in!", "success");
            } else {
                showAuthAlert("Account created! Please check your email to verify your account.", "success");
                authForm.reset();
            }
        }
    } catch (error) {
        console.error("Auth error:", error);
        showAuthAlert(error.message || "An authentication error occurred.");
    } finally {
        authSubmitBtn.disabled = false;
        btnText.textContent = originalText;
    }
}

// Handle Logout
async function handleLogout() {
    try {
        const { error } = await supabaseClient.auth.signOut();
        if (error) throw error;
        showNotification("Logged out successfully", "success");
    } catch (error) {
        console.error("Logout error:", error);
        showNotification("Logout failed: " + error.message, "error");
    }
}

// Event Listeners
fileInput.addEventListener("change", updateSelectedFileInfo);
uploadBtn.addEventListener("click", uploadFile);
searchInput.addEventListener("input", searchFiles);
fileTypeFilter.addEventListener("change", processAndRenderFiles);
fileSort.addEventListener("change", processAndRenderFiles);

// Authentication Event Listeners
tabLogin.addEventListener("click", () => setAuthMode("login"));
tabSignup.addEventListener("click", () => setAuthMode("signup"));
authForm.addEventListener("submit", handleAuthSubmit);
logoutBtn.addEventListener("click", handleLogout);

// Initialize App on Page Load
document.addEventListener("DOMContentLoaded", async () => {
    // Set up auth state change listener
    supabaseClient.auth.onAuthStateChange((event, session) => {
        console.log("Auth event:", event, session);
        handleAuthStateChange(session);
    });

    // Check initial session
    const { data: { session }, error } = await supabaseClient.auth.getSession();
    if (error) {
        console.error("Error getting session:", error);
    }
    handleAuthStateChange(session);
});
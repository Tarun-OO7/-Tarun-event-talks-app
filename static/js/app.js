// State management
let allNotes = [];
let filteredNotes = [];
let selectedNote = null;
let currentFilters = {
    search: '',
    type: 'all'
};

// DOM Elements
const notesList = document.getElementById('notesList');
const skeletonLoader = document.getElementById('skeletonLoader');
const emptyState = document.getElementById('emptyState');
const refreshBtn = document.getElementById('refreshBtn');
const refreshIcon = document.getElementById('refreshIcon');
const lastUpdatedText = document.getElementById('lastUpdatedText');
const searchInput = document.getElementById('searchInput');
const typeTagsContainer = document.getElementById('typeTags');
const statusPulse = document.getElementById('statusPulse');

// Stats DOM
const totalCount = document.getElementById('totalCount');
const featuresCount = document.getElementById('featuresCount');

// Tweet Composer DOM
const tweetDrawer = document.getElementById('tweetDrawer');
const mainGrid = document.querySelector('.main-grid');
const closeDrawerBtn = document.getElementById('closeDrawerBtn');
const drawerBadge = document.getElementById('drawerBadge');
const drawerDate = document.getElementById('drawerDate');
const drawerPreviewText = document.getElementById('drawerPreviewText');
const tweetContent = document.getElementById('tweetContent');
const charCounter = document.getElementById('charCounter');
const tweetBtn = document.getElementById('tweetBtn');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    fetchNotes(false);
    setupEventListeners();
});

// Event Listeners
function setupEventListeners() {
    // Refresh button
    refreshBtn.addEventListener('click', () => {
        fetchNotes(true);
    });

    // Real-time search
    searchInput.addEventListener('input', (e) => {
        currentFilters.search = e.target.value.trim().toLowerCase();
        applyFilters();
    });

    // Tag filtering
    typeTagsContainer.addEventListener('click', (e) => {
        if (e.target.classList.contains('tag-filter')) {
            // Update active state
            document.querySelectorAll('.tag-filter').forEach(btn => {
                btn.classList.remove('active');
            });
            e.target.classList.add('active');
            
            currentFilters.type = e.target.dataset.type;
            applyFilters();
        }
    });

    // Tweet text change (update char count)
    tweetContent.addEventListener('input', () => {
        updateCharCount();
    });

    // Post to Twitter button
    tweetBtn.addEventListener('click', () => {
        const text = tweetContent.value;
        if (text.length > 0 && text.length <= 280) {
            const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
            window.open(twitterUrl, '_blank', 'noopener,noreferrer');
        }
    });

    // Close Composer Drawer
    closeDrawerBtn.addEventListener('click', () => {
        deselectNote();
    });
}

// Fetch Notes from Backend
async function fetchNotes(forceRefresh = false) {
    showLoading(true);
    try {
        const url = `/api/notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        
        allNotes = data.notes || [];
        updateLastUpdated(data.last_updated);
        
        applyFilters();
    } catch (error) {
        console.error('Failed to load release notes:', error);
        alert('Could not retrieve release notes. Please try again.');
        showLoading(false);
    }
}

// Show/Hide Loading states
function showLoading(isLoading) {
    if (isLoading) {
        skeletonLoader.classList.remove('hidden');
        notesList.classList.add('hidden');
        emptyState.classList.add('hidden');
        refreshIcon.classList.add('spinning');
        refreshBtn.disabled = true;
        statusPulse.classList.add('pulsing');
    } else {
        skeletonLoader.classList.add('hidden');
        notesList.classList.remove('hidden');
        refreshIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
        statusPulse.classList.remove('pulsing');
    }
}

// Update Last Refreshed Time
function updateLastUpdated(isoString) {
    if (!isoString) {
        lastUpdatedText.textContent = 'Never';
        return;
    }
    const date = new Date(isoString);
    const options = { hour: '2-digit', minute: '2-digit', second: '2-digit' };
    lastUpdatedText.textContent = `Updated: ${date.toLocaleDateString(undefined, {month: 'short', day: 'numeric'})} at ${date.toLocaleTimeString(undefined, options)}`;
}

// Filter and Search logic (pure client-side)
function applyFilters() {
    filteredNotes = allNotes.filter(note => {
        // Search Filter
        const matchesSearch = currentFilters.search === '' || 
            note.text.toLowerCase().includes(currentFilters.search) ||
            note.type.toLowerCase().includes(currentFilters.search) ||
            note.date.toLowerCase().includes(currentFilters.search);
        
        // Type Tag Filter
        const matchesType = currentFilters.type === 'all' || 
            note.type.toLowerCase() === currentFilters.type.toLowerCase();
            
        return matchesSearch && matchesType;
    });

    renderStats();
    renderNotes();
    showLoading(false);
}

// Render Stats Count in Sidebar
function renderStats() {
    totalCount.textContent = allNotes.length;
    
    const features = allNotes.filter(n => n.type.toLowerCase() === 'feature').length;
    featuresCount.textContent = features;
}

// Render the List of Notes Cards
function renderNotes() {
    notesList.innerHTML = '';
    
    if (filteredNotes.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    
    filteredNotes.forEach(note => {
        const card = document.createElement('div');
        card.className = `glass-card note-card ${selectedNote && selectedNote.id === note.id ? 'selected' : ''}`;
        card.dataset.id = note.id;
        
        const typeClass = note.type.toLowerCase();
        
        card.innerHTML = `
            <div class="note-header">
                <span class="badge ${typeClass}">${note.type}</span>
                <span class="note-date">${note.date}</span>
            </div>
            <div class="note-body">
                ${note.html}
            </div>
            <div class="note-footer">
                <button class="btn btn-card-tweet">Select to Tweet</button>
            </div>
        `;
        
        card.addEventListener('click', (e) => {
            // Prevent selection trigger if they click a link inside the note-body
            if (e.target.tagName === 'A') {
                return;
            }
            selectNote(note);
        });
        
        notesList.appendChild(card);
    });
}

// Handle Note Selection
function selectNote(note) {
    // If the same note is clicked, deselect it
    if (selectedNote && selectedNote.id === note.id) {
        deselectNote();
        return;
    }

    selectedNote = note;
    
    // Highlight Card in list
    document.querySelectorAll('.note-card').forEach(card => {
        if (card.dataset.id === note.id) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });

    // Populate Composer Drawer
    drawerBadge.textContent = note.type;
    drawerBadge.className = `badge ${note.type.toLowerCase()}`;
    drawerDate.textContent = note.date;
    drawerPreviewText.textContent = note.text;
    
    // Generate drafted Tweet Text
    const draftedText = draftTweet(note);
    tweetContent.value = draftedText;
    
    // Update char counter
    updateCharCount();
    
    // Show drawer
    tweetDrawer.classList.remove('hidden');
    mainGrid.classList.add('drawer-open');
}

// Handle Deselection
function deselectNote() {
    selectedNote = null;
    document.querySelectorAll('.note-card').forEach(card => {
        card.classList.remove('selected');
    });
    
    tweetDrawer.classList.add('hidden');
    mainGrid.classList.remove('drawer-open');
}

// Compose/Draft Tweet template with formatting
function draftTweet(note) {
    const emojis = {
        'feature': '🚀',
        'change': '🔧',
        'deprecated': '⚠️',
        'fixed': '🛡️',
        'update': '⚙️'
    };
    
    const typeLower = note.type.toLowerCase();
    const emoji = emojis[typeLower] || '📢';
    const cleanDate = note.date.replace(',', '');
    
    const header = `${emoji} #BigQuery ${note.type} (${cleanDate}):\n`;
    const hashtags = `\n\n#GoogleCloud #SQL`;
    
    // X handles standard links by short-linking them, counting them as 23 characters.
    // However, to be safe, we will plan for normal link length calculations in character count.
    const linkStr = note.link ? `\n\nDetails: ${note.link}` : '';
    
    // Calculate size constraints
    // Max characters is 280
    // Standard URL counts as 23 characters on X. Let's calculate based on that.
    const linkLength = note.link ? 33 : 0; // "Details: " (9) + link (23) + newlines (2) = 34
    const fixedLength = header.length + hashtags.length + linkLength;
    const maxTextLength = 280 - fixedLength - 4; // Buffer for ellipsis
    
    let textBody = note.text;
    if (textBody.length > maxTextLength) {
        textBody = textBody.substring(0, maxTextLength).trim() + '...';
    }
    
    return `${header}${textBody}${linkStr}${hashtags}`;
}

// Update remaining character count
function updateCharCount() {
    const text = tweetContent.value;
    
    // Calculate length representing URLs as 23 characters (Twitter/X standard for any link)
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const urls = text.match(urlRegex) || [];
    
    let calculatedLength = text.length;
    urls.forEach(url => {
        // Subtract actual URL length and add 23 (standard t.co length)
        calculatedLength = calculatedLength - url.length + 23;
    });
    
    const charsRemaining = 280 - calculatedLength;
    charCounter.textContent = charsRemaining;
    
    // Color coding character count
    charCounter.className = 'char-counter';
    if (charsRemaining < 0) {
        charCounter.classList.add('danger');
        tweetBtn.disabled = true;
    } else if (charsRemaining <= 40) {
        charCounter.classList.add('warning');
        tweetBtn.disabled = false;
    } else {
        tweetBtn.disabled = false;
    }
}

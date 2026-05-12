const chatWindow = document.getElementById('chat-window');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const modeToggle = document.getElementById('mode-toggle');
const modeSubtitle = document.getElementById('mode-subtitle');
const toggleLabels = document.querySelectorAll('.toggle-label');

// Settings Elements
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeBtn = document.getElementById('close-modal-btn');
const saveBtn = document.getElementById('save-key-btn');
const apiKeyInput = document.getElementById('api-key-input');

let isTechMode = false;
let chatHistory = [];

// Initialize
updateModeUI();
checkApiKey();
resetChat();

// Modal Logic
settingsBtn.addEventListener('click', () => {
    apiKeyInput.value = localStorage.getItem('geminiApiKey') || '';
    settingsModal.classList.add('show');
});

closeBtn.addEventListener('click', () => {
    settingsModal.classList.remove('show');
});

saveBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    if (key) {
        localStorage.setItem('geminiApiKey', key);
    } else {
        localStorage.removeItem('geminiApiKey');
    }
    settingsModal.classList.remove('show');
});

function checkApiKey() {
    if (!localStorage.getItem('geminiApiKey')) {
        setTimeout(() => settingsModal.classList.add('show'), 1000);
    }
}

// Mode Logic
modeToggle.addEventListener('change', (e) => {
    isTechMode = e.target.checked;
    updateModeUI();
    resetChat();
});

function updateModeUI() {
    if (isTechMode) {
        modeSubtitle.innerText = "Tech Support Mode";
        toggleLabels[0].classList.remove('active');
        toggleLabels[1].classList.add('active');
    } else {
        modeSubtitle.innerText = "Medical Support Mode";
        toggleLabels[0].classList.add('active');
        toggleLabels[1].classList.remove('active');
    }
}

function resetChat() {
    chatHistory = [];
    chatWindow.innerHTML = '';
    const welcomeMsg = isTechMode 
        ? "Switched to Tech Support Mode. I am an advanced AI assistant powered by Gemini. How can I help you with your devices or software today?"
        : "Switched to Medical Support Mode. I am an advanced AI assistant powered by Gemini. How can I assist you today? **(Note: I do not provide professional medical advice)**";
    addBotMessage(marked.parse(welcomeMsg));
}

// Chat Logic
async function handleSend() {
    const text = userInput.value.trim();
    if (text === '') return;

    // Add user message
    addUserMessage(text);
    userInput.value = '';

    const apiKey = localStorage.getItem('geminiApiKey');
    if (!apiKey) {
        addBotMessage(marked.parse("⚠️ **Error:** Please set your Gemini API Key in the settings (gear icon) to use the advanced AI."));
        return;
    }

    // Show typing indicator
    const typingId = showTypingIndicator();
    scrollToBottom();

    try {
        const responseText = await callGeminiAPI(text, apiKey);
        removeTypingIndicator(typingId);
        addBotMessage(marked.parse(responseText));
    } catch (error) {
        removeTypingIndicator(typingId);
        addBotMessage(marked.parse(`⚠️ **Error:** Failed to connect to Gemini API. \n\n\`${error.message}\``));
    }
}

sendBtn.addEventListener('click', handleSend);
userInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSend();
});

async function callGeminiAPI(message, apiKey) {
    const systemInstruction = isTechMode 
        ? "You are an expert Technical Support Assistant. You provide clear, accurate, and helpful solutions to technical problems. Format your responses using markdown."
        : "You are an expert Medical Assistant. Provide helpful, informative answers about medical topics. Always include a disclaimer that you are not a doctor. Format your responses using markdown.";
        
    // Dynamically fetch an available model from the API
    const modelName = await getAvailableModel(apiKey);
    const url = `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${apiKey}`;
    
    // Format history for API
    const contents = chatHistory.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.text }]
    }));

    // Add current user message
    if (contents.length === 0) {
        // For Gemini 1.0 Pro, we prepend the system instruction to the very first user message
        contents.push({ role: "user", parts: [{ text: systemInstruction + "\n\nUser Query: " + message }] });
    } else {
        contents.push({ role: "user", parts: [{ text: message }] });
    }
    
    const payload = {
        contents: contents
    };
    
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    
    const data = await response.json();
    if (data.error) throw new Error(data.error.message);
    
    const replyText = data.candidates[0].content.parts[0].text;
    
    // update history
    chatHistory.push({ role: "user", text: message });
    chatHistory.push({ role: "model", text: replyText });
    
    return replyText;
}

async function getAvailableModel(apiKey) {
    const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
    const response = await fetch(listUrl);
    const data = await response.json();
    if (data.error) throw new Error("ListModels API Error: " + data.error.message);
    
    if (!data.models || data.models.length === 0) {
        throw new Error("No models returned by API for this key.");
    }
    
    let fallbackModel = null;
    for (const model of data.models) {
        if (model.supportedGenerationMethods && model.supportedGenerationMethods.includes("generateContent")) {
            fallbackModel = model.name;
            if (model.name.includes("flash") || model.name.includes("pro")) {
                return model.name;
            }
        }
    }
    if (fallbackModel) return fallbackModel;
    throw new Error("No supported generateContent models found for this API key.");
}

// UI Helpers
function addUserMessage(text) {
    const msgDiv = document.createElement('div');
    msgDiv.className = 'message user';
    msgDiv.innerHTML = `<div class="message-content">${escapeHTML(text)}</div>`;
    chatWindow.appendChild(msgDiv);
    scrollToBottom();
}

function addBotMessage(htmlContent) {
    const msgDiv = document.createElement('div');
    msgDiv.className = 'message bot';
    msgDiv.innerHTML = `<div class="message-content">${htmlContent}</div>`;
    chatWindow.appendChild(msgDiv);
    scrollToBottom();
}

function showTypingIndicator() {
    const id = 'typing-' + Date.now();
    const typingDiv = document.createElement('div');
    typingDiv.className = 'typing-indicator';
    typingDiv.id = id;
    typingDiv.innerHTML = `
        <div class="dot"></div>
        <div class="dot"></div>
        <div class="dot"></div>
    `;
    chatWindow.appendChild(typingDiv);
    scrollToBottom();
    return id;
}

function removeTypingIndicator(id) {
    const typingDiv = document.getElementById(id);
    if (typingDiv) {
        typingDiv.remove();
    }
}

function scrollToBottom() {
    chatWindow.scrollTop = chatWindow.scrollHeight;
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

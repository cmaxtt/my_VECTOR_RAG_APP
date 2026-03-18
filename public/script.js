document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('query-form');
  const input = document.getElementById('prompt-input');
  const chatHistory = document.getElementById('chat-history');
  const submitBtn = document.getElementById('submit-btn');

  // Auto-resize textarea
  input.addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = (this.scrollHeight) + 'px';
    if(this.value.trim() === '') {
      this.style.height = 'auto';
    }
  });

  // Submit on Enter (prevent default to avoid newline unless Shift+Enter)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (input.value.trim()) {
        form.dispatchEvent(new Event('submit'));
      }
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const prompt = input.value.trim();
    if (!prompt) return;

    // 1. Add User Message
    addMessage(prompt, 'user');
    
    // Clear & Reset input
    input.value = '';
    input.style.height = 'auto';
    
    // Disable input while processing
    input.disabled = true;
    submitBtn.disabled = true;

    // 2. Add Loading Indicator
    const loadingId = addLoadingIndicator();

    try {
      // 3. Send API Request
      const response = await fetch('/api/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ prompt })
      });

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      const data = await response.json();
      
      // 4. Remove Loading Indicator
      removeElement(loadingId);

      // 5. Add Bot Response
      addMessage(data.response, 'bot', data.contextUsed);

    } catch (error) {
      console.error('Error fetching response:', error);
      removeElement(loadingId);
      addMessage('Sorry, there was an error processing your request. Please try again.', 'bot', null, true);
    } finally {
      input.disabled = false;
      submitBtn.disabled = false;
      input.focus();
    }
  });

  function addMessage(text, sender, contextObj = null, isError = false) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${sender}-message`;
    
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = sender === 'user' ? '👤' : '🤖';

    const content = document.createElement('div');
    content.className = 'content';
    
    if (isError) {
      content.style.color = '#ef4444';
      content.style.borderColor = 'rgba(239, 68, 68, 0.3)';
    }

    // Format text handle newlines
    const textRender = document.createElement('div');
    textRender.innerHTML = text.replace(/\n/g, '<br>');
    content.appendChild(textRender);

    // Add Context Badge if available
    if (contextObj && contextObj.length > 0) {
      const badge = document.createElement('div');
      badge.className = 'context-badge';
      badge.textContent = `Retrieved ${contextObj.length} chunks from Vector DB`;
      content.appendChild(badge);
    }

    msgDiv.appendChild(avatar);
    msgDiv.appendChild(content);

    chatHistory.appendChild(msgDiv);
    scrollToBottom();
  }

  function addLoadingIndicator() {
    const id = 'loading-' + Date.now();
    const msgDiv = document.createElement('div');
    msgDiv.id = id;
    msgDiv.className = 'message bot-message';
    
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = '🤖';

    const content = document.createElement('div');
    content.className = 'content';
    
    const loading = document.createElement('div');
    loading.className = 'loading-indicator';
    loading.innerHTML = '<div class="dot"></div><div class="dot"></div><div class="dot"></div>';
    
    content.appendChild(loading);
    msgDiv.appendChild(avatar);
    msgDiv.appendChild(content);

    chatHistory.appendChild(msgDiv);
    scrollToBottom();
    
    return id;
  }

  function removeElement(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }

  function scrollToBottom() {
    chatHistory.scrollTop = chatHistory.scrollHeight;
  }
});

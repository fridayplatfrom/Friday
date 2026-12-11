// Shared, declarative website contracts. No credentials or executable repairs.
(()=>{const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};globalThis.FridayProviderCatalog=freeze({
  "chatgpt-web": {
    "id": "chatgpt-web",
    "conversationPath": "^/c/[^/]+/?$",
    "provisionalConversationPath": "^/c/local-chatgpt(?:%3[Aa]|:)",
    "name": "ChatGPT",
    "url": "https://chatgpt.com/",
    "revision": 1,
    "experimental": false,
    "backup": false,
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": true,
      "imageOutput": true,
      "fileTransfer": true,
      "twoWay": true
    },
    "selectors": {
      "hosts": [
        "chatgpt.com"
      ],
      "composer": [
        "#prompt-textarea",
        "#mobile-composer-prompt",
        "[contenteditable=\"true\"][role=\"textbox\"][aria-label=\"Ask ChatGPT\"]",
        "textarea[placeholder*=\"Ask\"]"
      ],
      "send": [
        "button[data-testid=\"send-button\"]",
        "button[aria-label=\"Send prompt\"]",
        "button[aria-label=\"Send message\"]",
        "button[aria-label=\"Send\"]"
      ],
      "responses": [
        "[data-message-author-role=\"assistant\"]",
        "[data-markdown-text-style=\"assistant-message\"]"
      ],
      "stop": [
        "button[data-testid=\"stop-button\"]",
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop streaming\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "button[data-testid=\"copy-turn-action-button\"]",
        "button[aria-label=\"Copy response\"]",
        "[data-talvt-turn-state=\"complete\"] [data-markdown-text-style=\"assistant-message\"]"
      ]
    }
  },
  "deepseek-web": {
    "id": "deepseek-web",
    "conversationPath": "^/a/chat/s/[^/]+/?$",
    "name": "DeepSeek",
    "url": "https://chat.deepseek.com/",
    "revision": 1,
    "experimental": true,
    "backup": true,
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "hosts": [
        "chat.deepseek.com"
      ],
      "composer": [
        "textarea[placeholder=\"Message DeepSeek\"]",
        "textarea"
      ],
      "send": [
        "[role=\"button\"].ds-button--primary.ds-button--circle",
        "button[aria-label=\"Send\"]",
        "[role=\"button\"][aria-label=\"Send\"]"
      ],
      "responses": [
        ".ds-assistant-message-main-content",
        ".ds-message .ds-markdown"
      ],
      "stop": [
        "button[aria-label=\"Stop\"]",
        "[role=\"button\"][aria-label=\"Stop\"]",
        ".ds-button--primary.ds-button--circle:has(svg rect)"
      ],
      "complete": [
        "[aria-label=\"Read aloud\"]",
        "[aria-label*=\"Copy\"]"
      ],
      "users": [
        ".ds-message:has(.ds-collapsible-text)"
      ],
      "correlation": "ordered-user-message"
    }
  },
  "gemini-web": {
    "id": "gemini-web",
    "name": "Gemini",
    "url": "https://gemini.google.com/app",
    "revision": 2,
    "conversationPath": "^/app/[^/]+/?$",
    "experimental": true,
    "backup": false,
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "hosts": [
        "gemini.google.com"
      ],
      "composer": [
        "rich-textarea [contenteditable=\"true\"]",
        "[contenteditable=\"true\"][role=\"textbox\"]"
      ],
      "send": [
        "button.send-button",
        "button[aria-label=\"Send message\"]"
      ],
      "responses": [
        "model-response .model-response-text",
        "model-response message-content"
      ],
      "stop": [
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop generating\"]"
      ],
      "complete": [
        "button[aria-label=\"Copy\"]"
      ],
      "users": [
        "user-query"
      ],
      "userText": ".query-text-line",
      "busy": [
        "model-response message-content .markdown[aria-busy=\"true\"]"
      ],
      "completionMarker": [
        ".markdown[aria-busy=\"false\"]"
      ],
      "responseContainer": "model-response",
      "correlation": "ordered-user-message"
    }
  },
  "kimi-web": {
    "id": "kimi-web",
    "name": "Kimi",
    "url": "https://www.kimi.ai/en",
    "revision": 3,
    "conversationPath": "^/chat/(?!history/?$)[^/]+/?$",
    "provisionalConversationPath": "^/chat/p[0-9a-f]{7}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/?$",
    "experimental": true,
    "backup": false,
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "hosts": [
        "www.kimi.ai",
        "www.kimi.com",
        "kimi.com"
      ],
      "composer": [
        ".chat-input-editor[contenteditable=\"true\"]",
        "[contenteditable=\"true\"][role=\"textbox\"]",
        "textarea"
      ],
      "send": [
        ".send-button-container",
        "button[aria-label=\"Send\"]",
        "[data-testid=\"send-button\"]",
        ".send-button"
      ],
      "responses": [
        ".segment-assistant .markdown-container:not(.toolcall-content-text) > .markdown",
        ".segment-assistant .markdown-container:not(.toolcall-content-text)",
        "[data-role=\"assistant\"]"
      ],
      "stop": [
        ".send-button-container.stop",
        ".send-button-container .stop-icon",
        "button[aria-label=\"Stop\"]",
        ".stop-button"
      ],
      "complete": [
        "button[aria-label=\"Read aloud\"]",
        "button[aria-label*=\"Copy\"]",
        ".segment-assistant .copy-button"
      ],
      "accessRequired": [
        "[data-testid=\"login-phone-input\"]"
      ],
      "users": [
        ".segment-user"
      ],
      "userText": ".user-content__text",
      "toolCodeHeading": "^HARNESS_TOOL_CALL\\s*(?:json)?\\s*(?:Copy)?$",
      "busy": [
        ".send-button-container.loading",
        ".send-button-container.stop"
      ],
      "errorNotices": [
        "[data-testid=\"confirm-dialog\"] .body"
      ],
      "responseContainer": ".segment-assistant",
      "correlation": "ordered-user-message"
    }
  },
  "claude-web": {
    "id": "claude-web",
    "name": "Claude",
    "url": "https://claude.ai/new",
    "revision": 2,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/chat/[^/]+/?$",
    "authHosts": [],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "send": [
        "button[aria-label=\"Send message\"]",
        "button[aria-label=\"Send Message\"]",
        "button[data-testid=\"send-button\"]"
      ],
      "stop": [
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop Response\"]"
      ],
      "complete": [
        "button[aria-label=\"Copy\"]",
        "button[aria-label=\"Copy response\"]",
        "button[data-testid=\"action-bar-copy\"]"
      ],
      "users": [
        "[data-testid=\"user-message\"]",
        ".font-user-message",
        "[data-message-author-role=\"user\"]"
      ],
      "responses": [
        "[data-testid=\"assistant-message\"] .standard-markdown",
        ".font-claude-response .standard-markdown",
        "[data-is-streaming] .font-claude-response",
        ".font-claude-response",
        "[data-testid=\"assistant-message\"]"
      ],
      "hosts": [
        "claude.ai"
      ],
      "composer": [
        "div.ProseMirror[contenteditable=\"true\"]",
        "[contenteditable=\"true\"][role=\"textbox\"][data-placeholder]",
        "[contenteditable=\"true\"][data-testid=\"chat-input\"]"
      ],
      "responseContainer": "[data-is-streaming], [data-testid=\"assistant-message\"], .group:has(.font-claude-response)",
      "accessRequired": [
        "form input[type=\"email\"]",
        "input[autocomplete=\"one-time-code\"]"
      ],
      "correlation": "ordered-user-message"
    }
  },
  "grok-web": {
    "id": "grok-web",
    "name": "Grok",
    "url": "https://grok.com/",
    "revision": 1,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/(?:c|chat)/[^/]+/?$",
    "authHosts": [
  "accounts.x.ai",
  "auth.grok.com"
],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "send": [
        "button[data-testid=\"chat-submit\"]",
        "button[aria-label=\"Submit\"]",
        "button[aria-label=\"Send\"]"
      ],
      "stop": [
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "button[aria-label=\"Copy\"]",
        "button[aria-label=\"Copy text\"]",
        "button[data-testid=\"copy-button\"]"
      ],
      "users": [
        "[data-role=\"user\"]",
        "[data-message-author-role=\"user\"]",
        "[data-testid=\"user-message\"]",
        ".message-bubble:not(:has(.response-content-markdown))"
      ],
      "responses": [
        ".response-content-markdown",
        "[data-role=\"assistant\"]",
        "[data-message-author-role=\"assistant\"]"
      ],
      "hosts": [
        "grok.com"
      ],
      "composer": [
        "textarea[aria-label=\"Message Grok\"]",
        "[contenteditable=\"true\"][aria-label=\"Message Grok\"]",
        "textarea[aria-label=\"Ask Grok anything\"]",
        "textarea[placeholder=\"What do you want to know?\"]",
        "div.tiptap[contenteditable=\"true\"]"
      ],
      "responseContainer": ".message-bubble, [data-role=\"assistant\"], [data-message-author-role=\"assistant\"]",
      "correlation": "ordered-user-message"
    }
  },
  "qwen-web": {
    "id": "qwen-web",
    "name": "Qwen",
    "url": "https://chat.qwen.ai/",
    "revision": 1,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/(?:c|chat)/[^/]+/?$",
    "authHosts": [
  "auth.qwen.ai"
],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "send": [
        "#send-message-button",
        "button[aria-label=\"Send message\"]",
        "button[aria-label=\"Send\"]"
      ],
      "stop": [
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "button[aria-label=\"Copy response\"]",
        "button[aria-label=\"Copy\"]",
        "button[data-testid=\"copy-button\"]"
      ],
      "users": [
        "[id^=\"user-message-\"]",
        "[data-role=\"user\"]",
        "[data-message-role=\"user\"]"
      ],
      "responses": [
        "[id^=\"response-content-container-\"]",
        "[data-role=\"assistant\"]",
        "[data-message-role=\"assistant\"]"
      ],
      "hosts": [
        "chat.qwen.ai"
      ],
      "composer": [
        "#chat-input",
        "textarea[placeholder*=\"Qwen\"]",
        "textarea[placeholder*=\"Ask\"]",
        "[contenteditable=\"true\"][role=\"textbox\"]"
      ],
      "responseContainer": "[id^=\"response-content-container-\"], [data-role=\"assistant\"], [data-message-role=\"assistant\"]",
      "correlation": "ordered-user-message"
    }
  },
  "mistral-web": {
    "id": "mistral-web",
    "name": "Mistral",
    "url": "https://chat.mistral.ai/",
    "revision": 2,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/(?:chat|work|c)/(?!new/?$)[^/]+/?$",
    "authHosts": [
  "auth.mistral.ai", "v2.auth.mistral.ai", "accounts.youtube.com"
],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "excludeResponse": ["button", "[role=\"button\"]", "[role=\"status\"]", "[aria-live]", ".markdown-fenced-code-root .select-none"],
      "send": [
        "button[aria-label=\"Send message\"]",
        "button[aria-label=\"Send\"]",
        "button[data-testid=\"send-button\"]"
      ],
      "stop": [
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "button[aria-label=\"Copy response\"]",
        "button[aria-label=\"Copy\"]",
        "button[data-testid=\"copy-button\"]"
      ],
      "users": [
        "[data-message-author-role=\"user\"]",
        "[data-message-role=\"user\"]",
        "[data-role=\"user\"]",
        "[data-testid=\"user-message\"]"
      ],
      "responses": [
          ":is([data-message-role=\"assistant\"], [data-role=\"assistant\"], [data-testid=\"assistant-message\"], [data-message-author-role=\"assistant\"]) [data-testid=\"text-message-part\"]",
        "[data-message-role=\"assistant\"]",
        "[data-role=\"assistant\"]",
        "[data-testid=\"assistant-message\"]",
        "[data-message-author-role=\"assistant\"]"
      ],
      "hosts": [
        "chat.mistral.ai"
      ],
      "composer": [
          ".rich-text-editor.ProseMirror[contenteditable=\"true\"]",
        "[contenteditable=\"true\"][data-lexical-editor=\"true\"]",
        "[contenteditable=\"true\"][role=\"textbox\"]",
        "textarea[placeholder*=\"Ask\"]",
        "textarea[placeholder*=\"Message\"]"
      ],
      "responseContainer": "[data-message-role=\"assistant\"], [data-role=\"assistant\"], [data-testid=\"assistant-message\"], [data-message-author-role=\"assistant\"]",
      "correlation": "ordered-user-message"
    }
  },
  "zai-web": {
    "id": "zai-web",
    "name": "Z.ai",
    "url": "https://chat.z.ai/",
    "revision": 2,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/c/[^/]+/?$",
    "authHosts": [],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "excludeResponse": [".thinking-block", ".thinking-chain-container", "button", "[role=\"button\"]", "[role=\"status\"]", "[aria-live]"],
      "send": [
        "#send-message-button",
        "button[aria-label=\"Send Message\"]",
        "button[aria-label=\"Send message\"]",
        "button[type=\"submit\"][aria-label=\"Send\"]"
      ],
      "stop": [
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "button.copy-response-button",
        "button[aria-label=\"Copy response\"]",
        "button[aria-label=\"Copy\"]",
        "button[data-testid=\"copy-button\"]"
      ],
      "users": [
        ".user-message[id^=\"message-\"]",
        "[id^=\"user-message-\"]",
        "[data-role=\"user\"]",
        "[data-message-role=\"user\"]"
      ],
      "responses": [
        "#response-content-container",
        "[id^=\"response-content-container-\"]",
        "[data-role=\"assistant\"]",
        "[data-message-role=\"assistant\"]"
      ],
      "hosts": [
        "chat.z.ai"
      ],
      "composer": [
        "#chat-input",
        "textarea[placeholder*=\"Ask\"]",
        "textarea[placeholder*=\"Message\"]",
        "[contenteditable=\"true\"][role=\"textbox\"]"
      ],
      "responseContainer": "[id^=\"message-\"]:not(.user-message)",
      "correlation": "ordered-user-message"
    }
  },
  "minimax-web": {
    "id": "minimax-web",
    "name": "MiniMax",
    "url": "https://agent.minimax.io/",
    "revision": 2,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/(?:chat|agent|task)/[^/]+/?$",
    "authHosts": ["account.minimax.io"],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "send": [
        "[data-testid=\"send-button\"][aria-label=\"Send message\"]",
        "button[aria-label=\"Send message\"]",
        "[role=\"button\"][aria-label=\"Send message\"]"
      ],
      "stop": [
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "button[aria-label=\"Copy response\"]",
        "button[aria-label=\"Copy\"]",
        "button[data-testid=\"copy-button\"]"
      ],
      "users": [
        "[data-testid=\"user-message\"]",
        "[data-message-role=\"user\"]",
        "[data-role=\"user\"]"
      ],
      "responses": [
        "[data-testid=\"assistant-message\"]",
        "[data-message-role=\"assistant\"]",
        "[data-role=\"assistant\"]"
      ],
      "hosts": [
        "agent.minimax.io"
      ],
      "composer": [
        "textarea[data-testid=\"message-textarea\"]",
        "textarea.rich-text-editor",
        "[data-testid=\"message-input\"] [contenteditable=\"true\"]"
      ],
      "responseContainer": "[data-testid=\"assistant-message\"], [data-message-role=\"assistant\"], [data-role=\"assistant\"]",
      "correlation": "ordered-user-message"
    }
  },
  "meta-web": {
    "id": "meta-web",
    "name": "Meta AI",
    "url": "https://www.meta.ai/",
    "revision": 1,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/(?:c|conversation|chat|prompt)/[^/]+/?$",
    "authHosts": [
      "www.facebook.com",
      "www.instagram.com"
    ],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "send": [
        "[role=\"button\"][aria-label=\"Send message\"]",
        "button[aria-label=\"Send\"]",
        "button[aria-label=\"Send message\"]"
      ],
      "stop": [
        "[role=\"button\"][aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "[role=\"button\"][aria-label=\"Copy\"]",
        "button[aria-label=\"Copy\"]"
      ],
      "users": [
        "[data-message-author-role=\"user\"]",
        "[data-message-role=\"user\"]",
        "[data-role=\"user\"]",
        "[data-testid=\"user-message\"]"
      ],
      "responses": [
        "[data-message-role=\"assistant\"]",
        "[data-role=\"assistant\"]",
        "[data-testid=\"assistant-message\"]"
      ],
      "hosts": [
        "www.meta.ai",
        "meta.ai"
      ],
      "composer": [
        "[contenteditable=\"true\"][role=\"textbox\"]",
        "textarea[placeholder*=\"Ask\"]",
        "textarea[placeholder*=\"Message\"]"
      ],
      "responseContainer": "[data-message-role=\"assistant\"], [data-role=\"assistant\"], [data-testid=\"assistant-message\"]",
      "correlation": "ordered-user-message"
    }
  },
  "copilot-web": {
    "id": "copilot-web",
    "name": "Microsoft Copilot",
    "url": "https://copilot.com/",
    "revision": 1,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/(?:chats|chat|c|conversations)/[^/]+/?$",
    "authHosts": [
      "login.live.com",
      "login.microsoftonline.com",
      "account.live.com"
    ],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "send": [
        "button[data-testid=\"submit-button\"]",
        "button[aria-label=\"Submit message\"]",
        "button[aria-label=\"Send message\"]",
        "button[aria-label=\"Send\"]"
      ],
      "stop": [
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "button[aria-label=\"Copy response\"]",
        "button[aria-label=\"Copy\"]",
        "button[data-testid=\"copy-button\"]"
      ],
      "users": [
        "[data-content=\"user-message\"]",
        "[data-author=\"user\"]",
        "[data-testid=\"user-message\"]",
        "[data-message-role=\"user\"]"
      ],
      "responses": [
        "[data-content=\"ai-message\"]",
        "[data-author=\"bot\"]",
        "[data-testid=\"assistant-message\"]",
        "[data-message-role=\"assistant\"]"
      ],
      "hosts": [
        "copilot.com",
        "copilot.microsoft.com"
      ],
      "composer": [
        "textarea#userInput",
        "textarea[data-testid=\"composer-input\"]",
        "textarea[placeholder*=\"Message Copilot\"]",
        "textarea[placeholder*=\"Ask\"]",
        "[contenteditable=\"true\"][role=\"textbox\"]"
      ],
      "responseContainer": "[data-content=\"ai-message\"], [data-author=\"bot\"], [data-testid=\"assistant-message\"], [data-message-role=\"assistant\"]",
      "correlation": "ordered-user-message"
    }
  },
  "perplexity-web": {
    "id": "perplexity-web",
    "name": "Perplexity",
    "url": "https://www.perplexity.ai/",
    "revision": 1,
    "experimental": true,
    "backup": false,
    "verification": "awaiting-live-test",
    "conversationPath": "^/(?:search|page)/[^/]+/?$",
    "authHosts": [],
    "capabilities": {
      "text": true,
      "toolProtocol": true,
      "imageInput": false,
      "imageOutput": false,
      "fileTransfer": false,
      "twoWay": false
    },
    "selectors": {
      "send": [
        "button[aria-label=\"Submit\"]",
        "button[aria-label=\"Send\"]",
        "button[data-testid=\"submit-button\"]"
      ],
      "stop": [
        "button[aria-label=\"Stop generating\"]",
        "button[aria-label=\"Stop response\"]",
        "button[aria-label=\"Stop\"]"
      ],
      "complete": [
        "button[aria-label=\"Copy response\"]",
        "button[aria-label=\"Copy\"]",
        "button[data-testid=\"copy-button\"]"
      ],
      "users": [
        "[data-testid=\"user-message\"]",
        "[data-testid=\"query\"]",
        "[data-message-role=\"user\"]",
        "[data-role=\"user\"]"
      ],
      "responses": [
        "[data-testid=\"answer\"]",
        "[data-testid=\"answer-content\"]",
        "[data-message-role=\"assistant\"]",
        "[data-role=\"assistant\"]"
      ],
      "hosts": [
        "www.perplexity.ai",
        "perplexity.ai"
      ],
      "composer": [
        "textarea[placeholder=\"Ask anything...\"]",
        "textarea[placeholder*=\"Ask\"]",
        "[contenteditable=\"true\"][data-lexical-editor=\"true\"]",
        "[contenteditable=\"true\"][role=\"textbox\"]"
      ],
      "responseContainer": "[data-testid=\"answer\"], [data-testid=\"answer-content\"], [data-message-role=\"assistant\"], [data-role=\"assistant\"]",
      "correlation": "ordered-user-message"
    }
  }
});})();

<template>
  <div class="chatbot-wrapper">
    <div
      class="chatbot-container"
      :class="{ 'preview-is-open': isPreviewOpen && previewState }"
      :style="containerStyles"
    >
      <div class="messages-area" ref="messagesArea">
        <div
          v-for="(msg, index) in messages"
          :key="index"
          class="message"
          :class="msg.role === 'user' ? 'user' : 'bot'"
          v-show="shouldDisplayMessage(msg)"
        >
          <div class="avatar" :class="msg.role === 'user' ? 'user' : 'bot'">{{ msg.role === 'user' ? 'U' : 'AI' }}</div>
          <div class="message-content">
            <!-- Thought区域（仅对assistant消息显示） -->
            <div v-if="msg.role === 'assistant' && msg.thought" class="thought-section">
              <div class="thought-header" @click="toggleThought(index)">
                <span class="thought-title">AI思考过程</span>
                <el-icon class="thought-toggle" :class="{ 'is-expanded': expandedThoughts.has(index) }">
                  <ArrowDown />
                </el-icon>
              </div>
              <div v-show="expandedThoughts.has(index)" class="thought-content">
                <MarkdownRenderer :content="msg.thought" @link-click="handleLinkClick" />
              </div>
            </div>
            
            <!-- 主要回答内容 -->
            <div class="text-bubble">
              <template v-if="msg.role === 'assistant'">
                <MarkdownRenderer :content="msg.content" @link-click="handleLinkClick" />
              </template>
              <template v-else>
                <template v-for="(part, partIndex) in parseMessage(msg.content)" :key="partIndex">
                  <span v-if="part.type === 'text'">{{ part.value }}</span>
                  <a v-else-if="part.type === 'link'" href="#" @click.prevent="handleLinkClick(part.targetView || '', part.targetParam)">
                    {{ part.text }}
                  </a>
                </template>
              </template>
            </div>

            <div v-if="msg.role === 'assistant' && msg.codes && msg.codes.length" class="code-links">
              <div class="code-links-title">相关源码</div>
              <ul class="code-links-list">
                <li v-for="(codeRef, codeIndex) in msg.codes" :key="codeIndex">
                  <a href="#" @click.prevent="handleCodeLink(codeRef)">
                    {{ formatCodeLink(codeRef) }}
                  </a>
                  <span v-if="codeRef.description" class="code-link-desc"> - {{ codeRef.description }}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div v-if="isTyping" class="message bot">
          <div class="avatar bot">AI</div>
          <div class="text-bubble typing-indicator">
            <span></span><span></span><span></span>
          </div>
        </div>
      </div>
      <div class="input-area">
        <el-form :inline="true" size="large" class="toolbar-form">
          <el-form-item label="RAG" style="margin-bottom: 5px">
            <el-switch v-model="isRagEnabled" inline-prompt active-text="开启" inactive-text="关闭" />
          </el-form-item>
          <el-form-item label="代码检索" style="margin-bottom: 5px">
            <el-switch v-model="isCodeRetrievalEnabled" inline-prompt active-text="开启" inactive-text="关闭" />
          </el-form-item>
        </el-form>
        <el-input
          v-model="userInput"
          placeholder="输入您的问题..."
          @keyup.enter="sendMessage"
          clearable
          size="large"
        >
          <template #append>
            <el-button @click="sendMessage" :icon="Promotion" />
          </template>
        </el-input>
      </div>
    </div>
    <div v-if="previewState" class="preview-sidebar" :class="{ 'is-open': isPreviewOpen }" :style="previewStyles">
      <div class="preview-toggle" @click="togglePreview">
        <el-icon>
          <ArrowLeft v-if="!isPreviewOpen" />
          <ArrowRight v-else />
        </el-icon>
      </div>
      <div
        v-if="previewState"
        class="preview-resizer"
        @mousedown.prevent="startResizing"
      ></div>
      <div class="preview-content">
        <PdfPreview
          v-if="previewState && previewState.type === 'pdf'"
          :source="previewState.source"
          :page="previewState.page"
          @view-details="handleViewDetails"
        />
        <CodePreview
          v-else-if="previewState && previewState.type === 'code'"
          :path="previewState.path"
          :start-line="previewState.startLine"
          :end-line="previewState.endLine"
          @view-details="handleViewDetails"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, nextTick, computed, onBeforeUnmount } from 'vue';
import { Promotion, ArrowRight, ArrowLeft, ArrowDown } from '@element-plus/icons-vue';
import PdfPreview from './PdfPreview.vue';
import CodePreview from './CodePreview.vue';
import MarkdownRenderer from './MarkdownRenderer.vue';
import { apiHelper } from '../utils/api-helper';
import type { ChatResponse, RetrievedDocument, CodeReference } from '../types';

const emit = defineEmits(['navigate']);

type Message = {
  role: 'user' | 'assistant';
  content: string;
  thought?: string;
  documents?: RetrievedDocument[];
  codes?: CodeReference[];
};

const userInput = ref('');
type PdfPreviewState = { type: 'pdf'; source: string; page: number };
type CodePreviewState = { type: 'code'; path: string; startLine: number; endLine: number };
type PreviewState = PdfPreviewState | CodePreviewState | null;

const messages = ref<Message[]>([]);
const isTyping = ref(false);
const messagesArea = ref<HTMLElement | null>(null);
const previewState = ref<PreviewState>(null);
const previewStyles = computed(() => ({ width: `${previewWidth.value}px` }));
const containerStyles = computed(() => {
  if (isPreviewOpen.value && previewState.value) {
    return { paddingRight: `${previewWidth.value}px` };
  }
  return {};
});
const isResizing = ref(false);
let resizeMoveHandler: ((event: MouseEvent) => void) | null = null;
let resizeUpHandler: ((event: MouseEvent) => void) | null = null;

const cleanupResizeListeners = () => {
  isResizing.value = false;
  if (resizeMoveHandler) {
    window.removeEventListener('mousemove', resizeMoveHandler);
    resizeMoveHandler = null;
  }
  if (resizeUpHandler) {
    window.removeEventListener('mouseup', resizeUpHandler);
    resizeUpHandler = null;
  }
};
const isPreviewOpen = ref(false);
const previewWidth = ref(500);
const isRagEnabled = ref(true); // 默认开启RAG
const isCodeRetrievalEnabled = ref(true); // 默认开启代码检索
const expandedThoughts = ref<Set<number>>(new Set()); // 存储展开的thought索引

const CHAPTER_PAGE_MAP: Record<number, number> = {
  1: 11, 2: 34, 3: 51, 4: 80, 5: 111, 6: 134, 7: 155, 
  8: 173, 9: 195, 10: 209, 11: 227, 12: 244, 13: 254, 
  14: 274, 15: 294, 16: 312
};

// 解析think标签，分离思考内容和回答内容
const parseThinkTags = (content: string) => {
  const thinkRegex = /<think>([\s\S]*?)<\/think>/g;
  const thinkContents: string[] = [];
  let cleanContent = content;
  
  // 提取所有think标签内容
  let match;
  while ((match = thinkRegex.exec(content)) !== null) {
    thinkContents.push(match[1].trim());
  }
  
  // 移除think标签，保留其他内容
  cleanContent = content.replace(thinkRegex, '').trim();
  
  return {
    thinkContents,
    cleanContent
  };
};

const parseMessage = (content: string) => {
  const parts = [];
  const regex = /\[([^\]]+)\]\(([^)]+)\)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: content.substring(lastIndex, match.index) });
    }
    const [_, text, target] = match;
    const [targetView, targetParam] = target.split(':');
    parts.push({ type: 'link', text, targetView: targetView as string, targetParam });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < content.length) {
    parts.push({ type: 'text', value: content.substring(lastIndex) });
  }

  return parts;
};

const handleLinkClick = (targetView: string | { view: string; param: string }, targetParam?: string) => {
  // 处理来自MarkdownRenderer的事件对象
  if (typeof targetView === 'object') {
    const { view, param } = targetView
    if (view === 'textbook' && param) {
      previewState.value = { type: 'pdf', source: `/textbook.pdf`, page: parseInt(param, 10) };
      isPreviewOpen.value = true;
    } else {
      emit('navigate', { view, param });
    }
    return
  }
  
  // 处理原有的字符串参数
  if (targetView === 'textbook' && targetParam) {
    previewState.value = { type: 'pdf', source: `/textbook.pdf`, page: parseInt(targetParam, 10) };
    isPreviewOpen.value = true;
  } else {
    emit('navigate', { view: targetView, param: targetParam });
  }
};

const handleViewDetails = () => {
  const currentPreview = previewState.value;
  if (!currentPreview) return;

  if (currentPreview.type === 'pdf') {
    emit('navigate', { view: 'textbook', param: String(currentPreview.page) });
    return;
  }

  const payload = {
    path: currentPreview.path,
    startLine: currentPreview.startLine,
    endLine: currentPreview.endLine
  };
  emit('navigate', { view: 'linuxSource', param: JSON.stringify(payload) });
  previewState.value = null;
  isPreviewOpen.value = false;
};

const togglePreview = () => {
  isPreviewOpen.value = !isPreviewOpen.value;
};

const startResizing = (event: MouseEvent) => {
  if (!isPreviewOpen.value) {
    isPreviewOpen.value = true;
  }

  cleanupResizeListeners();
  isResizing.value = true;
  const startX = event.clientX;
  const startWidth = previewWidth.value;

  resizeMoveHandler = (moveEvent: MouseEvent) => {
    if (!isResizing.value) return;
    const delta = startX - moveEvent.clientX;
    const nextWidth = Math.min(Math.max(startWidth + delta, 240), 800);
    previewWidth.value = nextWidth;
  };

  resizeUpHandler = () => {
    cleanupResizeListeners();
  };

  window.addEventListener('mousemove', resizeMoveHandler);
  window.addEventListener('mouseup', resizeUpHandler);
};

onBeforeUnmount(() => {
  cleanupResizeListeners();
});

const toggleThought = (index: number) => {
  if (expandedThoughts.value.has(index)) {
    expandedThoughts.value.delete(index);
  } else {
    expandedThoughts.value.add(index);
  }
};

const normalizeCodePath = (rawPath: string) => {
  const trimmed = (rawPath || '').trim().replace(/\\+/g, '/');
  if (!trimmed) return '';
  const withoutKernelPrefix = trimmed.replace(/^\/?kernel\//i, '');
  return withoutKernelPrefix.replace(/^\/+/, '');
};

const formatCodeLink = (code: CodeReference) => {
  const normalizedPath = normalizeCodePath(code.path);
  const start = Math.max(1, Math.floor(code.startLine ?? 1));
  const end = Math.max(start, Math.floor(code.endLine ?? start));
  const rangeText = end === start ? `${start}` : `${start}-${end}`;
  return `${normalizedPath}:${rangeText}`;
};

const handleCodeLink = (code: CodeReference) => {
  const path = normalizeCodePath(code.path);
  if (!path) return;
  const startLine = Math.max(1, Math.floor(code.startLine ?? 1));
  const endLine = Math.max(1, Math.floor(code.endLine ?? code.startLine ?? 1));
  previewState.value = {
    type: 'code',
    path,
    startLine,
    endLine
  };
  isPreviewOpen.value = true;
};

const shouldDisplayMessage = (msg: Message) => {
  if (msg.role === 'assistant') {
    const hasContent = Boolean(msg.content && msg.content.trim().length > 0);
    const hasThought = Boolean(msg.thought && msg.thought.trim().length > 0);
    const hasCodeRefs = Array.isArray(msg.codes) && msg.codes.length > 0;
    return hasContent || hasThought || hasCodeRefs;
  }
  return true;
};

const scrollToBottom = () => {
  nextTick(() => {
    if (messagesArea.value) {
      messagesArea.value.scrollTop = messagesArea.value.scrollHeight;
    }
  });
};

const sendMessage = async () => {
  const text = userInput.value.trim();
  if (!text) return;

  messages.value.push({ role: 'user', content: text });
  userInput.value = '';
  scrollToBottom();
  
  if (isPreviewOpen.value) {
    isPreviewOpen.value = false;
  }
  previewState.value = null;

  isTyping.value = true;

  // 为助手消息创建一个占位符
  const assistantMessageIndex = messages.value.length;
  messages.value.push({
    role: 'assistant',
    content: '',
    thought: '',
    documents: [],
    codes: []
  });
  scrollToBottom();

  try {
    const handleChunk = (chunk: Partial<ChatResponse>) => {
      const assistantMessage = messages.value[assistantMessageIndex];
      if (!assistantMessage) return;

      isTyping.value = false; // 收到第一个块就停止打字动画

      if (typeof chunk.answer === 'string' && chunk.answer) {
        assistantMessage.content += chunk.answer;
      }

      if (typeof chunk.thought === 'string' && chunk.thought) {
        assistantMessage.thought = chunk.thought;
      }

      if (Array.isArray(chunk.documents) && chunk.documents.length > 0 && (!assistantMessage.documents || assistantMessage.documents.length === 0)) {
        const processedDocuments = chunk.documents.map((doc) => {
          const chapter = doc.chapter ?? (() => {
            const match = doc.source.match(/ch(\d+)\.pdf/);
            return match ? parseInt(match[1], 10) : undefined;
          })();

          const basePage = chapter ? CHAPTER_PAGE_MAP[chapter] : 0;

          const calculatedPage = (() => {
            if (typeof doc.finalPage === 'number' && !Number.isNaN(doc.finalPage)) {
              return doc.finalPage;
            }

            let fallbackPage = basePage + (doc.page || 1) - 1;
            if (doc.pageRange) {
              const pageRangeMatch = doc.pageRange.match(/(\d+)(?:-(\d+))?/);
              if (pageRangeMatch) {
                const startPage = parseInt(pageRangeMatch[1], 10);
                fallbackPage = startPage + 10;
              }
            }
            return fallbackPage;
          })();

          return {
            ...doc,
            chapter,
            finalPage: calculatedPage,
          };
        });

        assistantMessage.documents = processedDocuments;

        if (
          processedDocuments.length > 0 &&
          typeof processedDocuments[0].finalPage === 'number' &&
          (!previewState.value || previewState.value.type !== 'code')
        ) {
          const firstDoc = processedDocuments[0];
          previewState.value = { type: 'pdf', source: `/textbook.pdf`, page: firstDoc.finalPage };
        }
      }

      if (Array.isArray(chunk.codes) && chunk.codes.length > 0) {
        const validCodes = chunk.codes.filter((code) => typeof code.path === 'string' && code.path.trim().length > 0);
        if (validCodes.length > 0) {
          assistantMessage.codes = validCodes.map((code) => ({
            ...code,
            path: normalizeCodePath(code.path),
            startLine: Math.max(1, Math.floor((code.startLine ?? 1))),
            endLine: Math.max(1, Math.floor(code.endLine ?? code.startLine ?? 1))
          }));
        }
      }
      scrollToBottom();
    };

    const finalResponse = await apiHelper.sendChatMessage(
      text,
      isRagEnabled.value,
  isCodeRetrievalEnabled.value,
      handleChunk
    );

    // 流结束后，用最终的完整响应更新消息
    const assistantMessage = messages.value[assistantMessageIndex];
    if (assistantMessage) {
      const { thinkContents, cleanContent } = parseThinkTags(finalResponse.answer || '');
      
      let combinedThought = finalResponse.thought || '';
      if (thinkContents.length > 0) {
        const thinkSection = thinkContents.map((think, index) => 
          `### **思考过程 ${thinkContents.length > 1 ? index + 1 : ''}**\n\n${think}`
        ).join('\n\n---\n\n');
        
        if (combinedThought) {
          combinedThought += '\n\n---\n\n' + thinkSection;
        } else {
          combinedThought = thinkSection;
        }
      }
      
      assistantMessage.content = cleanContent;
      assistantMessage.thought = combinedThought;
      if (Array.isArray(finalResponse.codes) && finalResponse.codes.length > 0) {
        const validCodes = finalResponse.codes.filter((code) => typeof code.path === 'string' && code.path.trim().length > 0);
        if (validCodes.length > 0) {
          assistantMessage.codes = validCodes.map((code) => ({
            ...code,
            path: normalizeCodePath(code.path),
            startLine: Math.max(1, Math.floor((code.startLine ?? 1))),
            endLine: Math.max(1, Math.floor(code.endLine ?? code.startLine ?? 1))
          }));
        }
      }
    }

  } catch (error) {
    console.error('Error sending message:', error);
    const assistantMessage = messages.value[assistantMessageIndex];
    if (assistantMessage) {
      assistantMessage.content = '抱歉，处理您的请求时发生错误。';
    } else {
       messages.value.push({
        role: 'assistant',
        content: '抱歉，处理您的请求时发生错误。'
      });
    }
  } finally {
    isTyping.value = false;
    scrollToBottom();
  }
};
</script>

<style scoped>
.chatbot-wrapper {
  display: flex;
  height: 100%;
  width: 100%;
  overflow: hidden;
  border-radius: 12px;
  background-color: #f9fafb;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
  position: relative;
}

.chatbot-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.preview-sidebar {
  position: absolute;
  top: 0;
  right: 0;
  height: 100%;
  transform: translateX(100%);
  border-left: 1px solid #e4e7ed;
  transition: transform 0.3s ease;
  background-color: #fff;
  z-index: 20;
  box-shadow: -2px 0 8px rgba(0,0,0,0.1);
  display: flex;
  flex-direction: column;
}

.preview-content {
  flex: 1;
  overflow-y: auto;
  /* padding: 20px; */
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.preview-resizer {
  position: absolute;
  top: 0;
  left: -6px;
  width: 6px;
  height: 100%;
  cursor: e-resize;
  background-color: transparent;
  z-index: 1;
}

.preview-resizer:hover {
  background-color: rgba(59, 130, 246, 0.25);
}

.preview-sidebar.is-open {
  transform: translateX(0);
}

.preview-toggle {
  position: absolute;
  top: 50%;
  left: 0;
  transform: translateY(-50%) translateX(-100%);
  width: 24px;
  height: 48px;
  background-color: #fff;
  border: 1px solid #e4e7ed;
  border-right: none;
  border-radius: 8px 0 0 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: -2px 0 8px rgba(0,0,0,0.05);
  z-index: 10;
}

.preview-toggle:hover {
  background-color: #f5f7fa;
}

.messages-area {
  flex-grow: 1;
  padding: 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.message {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  max-width: 80%;
}

.message-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
}

.message.user {
  align-self: flex-end;
  flex-direction: row-reverse;
}

.message.bot {
  align-self: flex-start;
}

.avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  color: white;
  flex-shrink: 0;
}

.avatar.user {
  background-color: #409eff;
}

.avatar.bot {
  background-color: #67c23a;
}

.text-bubble {
  padding: 12px 16px;
  border-radius: 18px;
  line-height: 1.6;
  font-size: 14px;
  text-align: left;
}

.message.user .text-bubble {
  background-color: #409eff;
  color: white;
  border-top-right-radius: 4px;
}

.message.bot .text-bubble {
  background-color: #eef;
  color: #333;
  border-top-left-radius: 4px;
}

.message.bot .text-bubble a {
  color: #409eff;
  text-decoration: underline;
  font-weight: bold;
  cursor: pointer;
}

.message.bot .text-bubble a:hover {
  color: #79bbff;
}

.code-links {
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background-color: #f0f9ff;
  border: 1px solid #bae6fd;
  text-align: left;
}

.code-links-title {
  font-size: 13px;
  font-weight: 600;
  color: #0369a1;
  margin-bottom: 6px;
}

.code-links-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}

.code-links-list a {
  color: #0284c7;
  text-decoration: underline;
  font-weight: 500;
}

.code-links-list a:hover {
  color: #0ea5e9;
}

.code-link-desc {
  color: #475569;
  margin-left: 4px;
  font-size: 12px;
}

.input-area {
  padding: 10px 20px 20px;
  border-top: 1px solid #e4e7ed;
  background-color: #ffffff;
}

.toolbar-form {
  display: flex;
  justify-content: flex-end;
}

.typing-indicator span {
  height: 8px;
  width: 8px;
  background-color: #909399;
  border-radius: 50%;
  display: inline-block;
  animation: wave 1.4s infinite ease-in-out both;
}

.typing-indicator span:nth-child(1) {
  animation-delay: -0.32s;
}

.typing-indicator span:nth-child(2) {
  animation-delay: -0.16s;
}

@keyframes wave {
  0%, 80%, 100% {
    transform: scale(0);
  }
  40% {
    transform: scale(1.0);
  }
}

/* Thought区域样式 */
.thought-section {
  margin-bottom: 8px;
}

.thought-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background-color: #f0f9ff;
  border: 1px solid #bae6fd;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  user-select: none;
}

.thought-header:hover {
  background-color: #e0f2fe;
  border-color: #7dd3fc;
}

.thought-title {
  font-size: 13px;
  font-weight: 500;
  color: #0369a1;
}

.thought-toggle {
  color: #0369a1;
  transition: transform 0.2s ease;
  font-size: 14px;
}

.thought-toggle.is-expanded {
  transform: rotate(180deg);
}

.thought-content {
  margin-top: 8px;
  padding: 12px;
  background-color: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
}

.thought-content .markdown-content {
  font-size: 13px;
}

.thought-content .markdown-content :deep(h1),
.thought-content .markdown-content :deep(h2),
.thought-content .markdown-content :deep(h3),
.thought-content .markdown-content :deep(h4),
.thought-content .markdown-content :deep(h5),
.thought-content .markdown-content :deep(h6) {
  font-size: 14px;
  margin: 0.5em 0 0.3em 0;
}

.thought-content .markdown-content :deep(p) {
  margin: 0.3em 0;
}

.thought-content .markdown-content :deep(ul),
.thought-content .markdown-content :deep(ol) {
  margin: 0.3em 0;
  padding-left: 1.2em;
}

.thought-content .markdown-content :deep(li) {
  margin: 0.1em 0;
}
</style>

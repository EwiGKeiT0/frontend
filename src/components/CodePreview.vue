<template>
  <div class="code-preview">
    <div class="preview-header">
      <div class="info">
        <span class="file-path">{{ displayPath }}</span>
        <span class="line-range">第 {{ startLine }} - {{ endLine }} 行</span>
      </div>
  <el-button size="small" type="primary" @click="handleNavigate">跳转至该代码</el-button>
    </div>

    <div class="preview-body" v-if="error">
      <el-empty :description="error" />
    </div>
    <div class="preview-body" v-else>
      <el-skeleton v-if="loading" :rows="6" animated />
      <el-empty v-else-if="!displayedLines.length" description="未找到对应的代码片段" />
      <div v-else class="code-scroll hljs">
        <div
          v-for="line in displayedLines"
          :key="line.number"
          :class="['code-line', line.isHighlighted ? 'is-highlighted' : '']"
        >
          <span class="line-number">{{ line.number }}</span>
          <span class="line-content" v-html="line.html"></span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import hljs from 'highlight.js/lib/core';
import cLang from 'highlight.js/lib/languages/c';
import 'highlight.js/styles/github-dark.css';

const props = defineProps({
  path: {
    type: String,
    required: true
  },
  startLine: {
    type: Number,
    required: true
  },
  endLine: {
    type: Number,
    required: true
  }
});

const emit = defineEmits(['view-details']);

if (!hljs.getLanguage('c')) {
  hljs.registerLanguage('c', cLang);
}

const loading = ref(false);
const error = ref('');
const fileContent = ref('');
let requestToken = 0;

const normalizedPath = computed(() => {
  return (props.path || '').replace(/\\+/g, '/').replace(/^\/+/, '');
});

const displayPath = computed(() => normalizedPath.value || '未知文件');

const fetchFile = async () => {
  const token = ++requestToken;
  if (!normalizedPath.value) {
    error.value = '无法识别的文件路径';
    fileContent.value = '';
    return;
  }

  loading.value = true;
  error.value = '';
  fileContent.value = '';
  try {
    const response = await fetch(`/kernel/${normalizedPath.value}`);
    if (!response.ok) {
      throw new Error(`读取源码失败: ${response.status}`);
    }
    const text = await response.text();
    if (token !== requestToken) {
      return;
    }
    fileContent.value = text;
  } catch (err) {
    console.error('[CodePreview] load file error', err);
    if (token === requestToken) {
      error.value = err instanceof Error ? err.message : '读取源码失败';
      fileContent.value = '';
    }
  } finally {
    if (token === requestToken) {
      loading.value = false;
    }
  }
};

watch(
  () => [props.path, props.startLine, props.endLine],
  () => {
    fetchFile();
  },
  { immediate: true }
);

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const displayedLines = computed(() => {
  if (!fileContent.value) return [] as Array<{ number: number; html: string; isHighlighted: boolean }>;

  const rawLines = fileContent.value.split('\n');
  const start = Math.max(1, Math.min(props.startLine, rawLines.length));
  const end = Math.max(start, Math.min(props.endLine, rawLines.length));
  const contextPadding = 2;
  const previewStart = Math.max(1, start - contextPadding);
  const previewEnd = Math.min(rawLines.length, end + contextPadding);
  const snippet = rawLines.slice(previewStart - 1, previewEnd).join('\n');

  let highlighted: string[] = [];
  try {
    highlighted = hljs.highlight(snippet, { language: 'c' }).value.split('\n');
  } catch (err) {
    console.warn('[CodePreview] highlight failed, fallback to plain text', err);
    highlighted = snippet.split('\n').map((line) => escapeHtml(line) || '&nbsp;');
  }

  return highlighted.map((html, index) => {
    const lineNumber = previewStart + index;
    const isHighlighted = lineNumber >= start && lineNumber <= end;
    return {
      number: lineNumber,
      html: html || '&nbsp;',
      isHighlighted
    };
  });
});

const handleNavigate = () => {
  emit('view-details');
};
</script>

<style scoped>
.code-preview {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  box-sizing: border-box;
  padding: 12px;
  gap: 12px;
}

.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow: hidden;
}

.file-path {
  font-weight: 600;
  color: #0369a1;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}

.line-range {
  font-size: 12px;
  color: #475569;
}

.preview-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.code-scroll {
  flex: 1;
  overflow: auto;
  background-color: #1e1e1e;
  border-radius: 6px;
  padding: 12px;
  font-family: 'Fira Code', Consolas, 'Courier New', monospace;
  font-size: 13px;
  color: #f8fafc;
}

.code-line {
  display: flex;
  align-items: flex-start;
  white-space: pre;
  tab-size: 4;
  border-radius: 4px;
  padding: 0 6px;
}

.line-number {
  width: 48px;
  flex-shrink: 0;
  text-align: right;
  padding-right: 12px;
  color: #94a3b8;
  user-select: none;
}

.line-content {
  flex: 1;
  text-align: left;
}

.code-line.is-highlighted {
  background-color: rgba(59, 130, 246, 0.2);
}
</style>

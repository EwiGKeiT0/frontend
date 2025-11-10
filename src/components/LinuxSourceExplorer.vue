<template>
  <div class="linux-source-explorer">
    <el-card class="tree-card" shadow="never">
      <template #header>
        <div class="panel-header">
          <span class="panel-title">源码文件夹</span>
          <el-input
            v-model="filterText"
            placeholder="过滤文件或文件夹"
            size="small"
            clearable
          />
        </div>
      </template>
      <el-skeleton v-if="treeLoading" :rows="6" animated />
      <el-empty v-else-if="treeData.length === 0" description="未找到源码目录" />
      <el-scrollbar v-else class="tree-scroll" height="100%">
        <el-tree
          ref="treeRef"
          :data="treeData"
          :props="treeProps"
          :default-expand-all="false"
          :highlight-current="true"
          :expand-on-click-node="false"
          :filter-node-method="filterTreeNode"
          @node-click="handleNodeClick"
          class="tree"
        />
      </el-scrollbar>
    </el-card>

    <el-card class="viewer-card" shadow="never">
      <template #header>
        <div class="panel-header">
          <span class="panel-title">{{ selectedFilePath ? selectedFilePath : '选择一个文件以查看源码' }}</span>
          <div class="panel-actions" v-if="selectedFilePath">
            <el-button
              size="small"
              @click="copyFilePath"
            >复制源码路径</el-button>
          </div>
        </div>
      </template>
      <el-empty
        v-if="!selectedFilePath && !fileLoading"
        description="请选择一个文件"
      />
      <div v-else class="viewer-content">
        <section class="code-section">
          <el-skeleton v-if="fileLoading" :rows="10" animated class="code-skeleton" />
          <div
            v-else
            class="code-viewer hljs"
            ref="codeViewerRef"
          >
            <div
              v-for="line in highlightedLines"
              :key="line.number"
              :class="['code-line', isLineHighlighted(line.number) ? 'is-highlighted' : '']"
              :data-line="line.number"
            >
              <span class="line-number">{{ line.number }}</span>
              <span class="line-content" v-html="line.html"></span>
            </div>
          </div>
        </section>
        <section class="doc-section">
          <el-skeleton v-if="docLoading" :rows="6" animated />
          <el-alert
            v-else-if="docError"
            type="info"
            :closable="false"
            show-icon
          >
            <template #title>{{ docError }}</template>
          </el-alert>
          <div
            v-else
            class="doc-viewer markdown-body"
            ref="docViewerRef"
            v-html="docHtml"
          ></div>
        </section>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, computed, nextTick } from 'vue';
import { ElMessage } from 'element-plus';
import { marked } from 'marked';
import hljs from 'highlight.js/lib/core';
import cLang from 'highlight.js/lib/languages/c';
import 'highlight.js/styles/github-dark.css';

interface KernelTreeNode {
  name: string;
  type: 'file' | 'directory';
  path: string;
  children?: KernelTreeNode[];
}

interface HighlightedLine {
  number: number;
  html: string;
}

if (!hljs.getLanguage('c')) {
  hljs.registerLanguage('c', cLang);
}

const treeData = ref<KernelTreeNode[]>([]);
const treeLoading = ref(true);
const fileLoading = ref(false);
const selectedFileContent = ref('');
const selectedFilePath = ref('');
const filterText = ref('');
const treeRef = ref();
const codeViewerRef = ref<HTMLDivElement | null>(null);
const highlightRange = ref<{ start: number; end: number } | null>(null);
let loadRequestToken = 0;
let docRequestToken = 0;

const docLoading = ref(false);
const docContent = ref('');
const docError = ref('');
const docViewerRef = ref<HTMLDivElement | null>(null);

const docHtml = computed(() => {
  if (!docContent.value) return '';
  return marked.parse(docContent.value);
});

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isCHighlight = computed(() => {
  if (!selectedFilePath.value) return false;
  const normalized = selectedFilePath.value.toLowerCase();
  return normalized.endsWith('.c') || normalized.endsWith('.h');
});

const highlightedLines = computed<HighlightedLine[]>(() => {
  if (!selectedFileContent.value) return [];

  const rawLines = selectedFileContent.value.split('\n');

  if (!isCHighlight.value) {
    return rawLines.map((line, index) => ({
      number: index + 1,
      html: escapeHtml(line) || '&nbsp;',
    }));
  }

  try {
    const highlighted = hljs.highlight(selectedFileContent.value, { language: 'c' }).value.split('\n');
    return highlighted.map((line, index) => ({
      number: index + 1,
      html: line || '&nbsp;',
    }));
  } catch (error) {
    console.error('[LinuxSourceExplorer] highlight failed', error);
    return rawLines.map((line, index) => ({
      number: index + 1,
      html: escapeHtml(line) || '&nbsp;',
    }));
  }
});

const isLineHighlighted = (lineNumber: number) => {
  const range = highlightRange.value;
  if (!range) return false;
  return lineNumber >= range.start && lineNumber <= range.end;
};

const treeProps = {
  children: 'children',
  label: 'name',
};

const filterTreeNode = (value: string, data: KernelTreeNode) => {
  if (!value) return true;
  return data.name.toLowerCase().includes(value.toLowerCase());
};

const fetchTree = async () => {
  try {
    const response = await fetch('/kernel_tree.json');
    if (!response.ok) {
      throw new Error(`请求失败: ${response.status}`);
    }
    const payload = await response.json();
    treeData.value = payload.children || [];
  } catch (error) {
    console.error(error);
    ElMessage.error('无法加载源码目录结构');
    treeData.value = [];
  } finally {
    treeLoading.value = false;
  }
};

const loadFileContent = async (relativePath: string) => {
  const requestToken = ++loadRequestToken;
  fileLoading.value = true;
  selectedFileContent.value = '';
  selectedFilePath.value = relativePath;
  try {
    const response = await fetch(`/kernel/${relativePath}`);
    if (!response.ok) {
      throw new Error(`文件加载失败: ${response.status}`);
    }
    const text = await response.text();
    selectedFileContent.value = text;
  } catch (error) {
    console.error(error);
    ElMessage.error('读取源码失败，可能为二进制文件');
    selectedFileContent.value = '';
    selectedFilePath.value = '';
    highlightRange.value = null;
    if (requestToken === loadRequestToken) {
      docRequestToken += 1;
      docLoading.value = false;
      docContent.value = '';
      docError.value = '源码读取失败，无法加载解析';
    }
  } finally {
    if (requestToken !== loadRequestToken) {
      return;
    }
    fileLoading.value = false;
  }
};

const deriveDocCandidates = (relativePath: string): string[] => {
  const sanitized = normalizePath(relativePath);
  if (!sanitized) return [];
  const withoutExt = sanitized.replace(/\.[^/.]+$/, '');
  const candidates = new Set<string>();
  if (withoutExt) {
    candidates.add(`${withoutExt}.md`);
  }
  const baseName = withoutExt.split('/').pop();
  if (baseName) {
    candidates.add(`${baseName}.md`);
  }
  return Array.from(candidates);
};

const loadDocContent = async (relativePath: string) => {
  const requestToken = ++docRequestToken;
  docLoading.value = true;
  docContent.value = '';
  docError.value = '';

  const candidates = deriveDocCandidates(relativePath);
  if (!candidates.length) {
    docLoading.value = false;
    docError.value = '暂无源码解析';
    return;
  }

  let found = false;

  for (const candidate of candidates) {
    try {
      const response = await fetch(`/kernel_docs/${candidate}`);
      if (!response.ok) {
        if (response.status === 404) {
          continue;
        }
        throw new Error(`文档加载失败: ${response.status}`);
      }
      const text = await response.text();
      if (requestToken !== docRequestToken) {
        return;
      }
      docContent.value = text;
      docError.value = '';
      found = true;
      await nextTick();
      if (docViewerRef.value) {
        docViewerRef.value.scrollTop = 0;
      }
      break;
    } catch (error) {
      console.error('[LinuxSourceExplorer] doc load failed', error);
      if (requestToken !== docRequestToken) {
        return;
      }
      docError.value = '读取源码解析失败';
      break;
    }
  }

  if (requestToken !== docRequestToken) {
    return;
  }

  if (!found && !docError.value) {
    docError.value = '暂无源码解析';
  }

  docLoading.value = false;
};

const normalizePath = (rawPath: string) => {
  const trimmed = (rawPath || '').trim().replace(/\\+/g, '/');
  if (!trimmed) return '';
  const withoutKernelPrefix = trimmed.replace(/^\/?kernel\//i, '');
  return withoutKernelPrefix.replace(/^\/+/, '');
};

const openFile = async (relativePath: string, startLine?: number, endLine?: number) => {
  const sanitizedPath = normalizePath(relativePath);
  if (!sanitizedPath) {
    highlightRange.value = null;
    docRequestToken += 1;
    docLoading.value = false;
    docContent.value = '';
    docError.value = '';
    return;
  }
  const normalizedStart = startLine !== undefined ? Math.max(1, Math.floor(startLine)) : undefined;
  const normalizedEndCandidate = endLine !== undefined ? Math.max(1, Math.floor(endLine)) : normalizedStart;
  highlightRange.value = normalizedStart
    ? {
        start: normalizedStart,
        end: Math.max(normalizedStart, normalizedEndCandidate ?? normalizedStart),
      }
    : null;

  await loadFileContent(sanitizedPath);
  if (selectedFilePath.value === sanitizedPath) {
    void loadDocContent(sanitizedPath);
  }
  await nextTick();

  if (highlightRange.value && codeViewerRef.value) {
    const targetLine = highlightRange.value.start;
    const lineElement = codeViewerRef.value.querySelector(`[data-line="${targetLine}"]`) as HTMLElement | null;
    if (lineElement) {
      lineElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
};

const handleNodeClick = (data: KernelTreeNode) => {
  if (data.type === 'file') {
    openFile(data.path);
  }
};

const copyFilePath = async () => {
  if (!selectedFilePath.value) return;
  try {
    await navigator.clipboard.writeText(selectedFilePath.value);
    ElMessage.success('文件路径已复制');
  } catch (error) {
    console.error(error);
    ElMessage.error('复制失败，请手动复制');
  }
};

watch(filterText, (value) => {
  treeRef.value?.filter(value);
});

onMounted(() => {
  fetchTree();
});

defineExpose({
  openFile,
});
</script>

<style scoped>
.linux-source-explorer {
  display: grid;
  grid-template-columns: 250px 1fr;
  gap: 20px;
  height: calc(100vh - 160px);
}

.tree-card,
.viewer-card {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.tree-card :deep(.el-card__body) {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 12px;
  min-height: 0;
  box-sizing: border-box;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-height: 0;
}

.panel-title {
  flex: 1;
  font-size: 13px;
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 0 1 auto;
}

.tree-card .panel-header {
  flex-wrap: wrap;
}

.viewer-card :deep(.el-card__header) {
  padding: 10px 12px;
}

.tree-scroll {
  flex: 1;
  min-height: 0;
  height: 100%;
}

.tree-scroll :deep(.el-scrollbar__wrap) {
  max-height: 100%;
}

.tree-scroll :deep(.el-scrollbar__view) {
  width: 100%;
}

.tree {
  width: 100%;
}

.viewer-card :deep(.el-card__body) {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  overflow: hidden;
  padding: 0;
  box-sizing: border-box;
  gap: 0;
}

.viewer-content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 0;
  min-width: 0;
}

.panel-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.code-section,
.doc-section {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}

.code-section {
  flex: 1 1 55%;
}

.doc-section {
  flex: 1 1 45%;
}

.code-skeleton {
  flex: 1;
}

.doc-viewer {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 12px;
  border-radius: 6px;
  background-color: #f7f7f7;
  color: #1f1f1f;
  font-size: 14px;
  line-height: 1.6;
  text-align: left;
}

.doc-viewer :deep(h1),
.doc-viewer :deep(h2),
.doc-viewer :deep(h3),
.doc-viewer :deep(h4),
.doc-viewer :deep(h5),
.doc-viewer :deep(h6) {
  margin: 12px 0 8px;
  font-weight: 600;
  color: #111;
}

.doc-viewer :deep(p) {
  margin: 8px 0;
}

.doc-viewer :deep(ul),
.doc-viewer :deep(ol) {
  margin: 8px 0 8px 20px;
}

.doc-viewer :deep(code) {
  font-family: 'Fira Code', Consolas, 'Courier New', monospace;
  background-color: rgba(27, 31, 35, 0.08);
  padding: 2px 4px;
  border-radius: 4px;
}

.doc-viewer :deep(pre) {
  background-color: #1e1e1e;
  color: #f0f0f0;
  padding: 12px;
  border-radius: 6px;
  overflow: auto;
}

.doc-viewer :deep(a) {
  color: #2563eb;
  text-decoration: none;
}

.doc-viewer :deep(a:hover) {
  text-decoration: underline;
}

.code-viewer {
  flex: 1;
  min-height: 0;
  height: 100%;
  border-radius: 6px;
  overflow: auto;
  background-color: #1e1e1e;
  color: #f0f0f0;
  padding: 12px;
  box-sizing: border-box;
  font-size: 13px;
  font-family: 'Fira Code', Consolas, 'Courier New', monospace;
  display: flex;
  flex-direction: column;
  gap: 0;
}

.code-line {
  display: flex;
  align-items: flex-start;
  white-space: pre;
  tab-size: 4;
}

.code-line.is-highlighted {
  background-color: rgba(37, 99, 235, 0.18);
  border-radius: 4px;
}

.line-number {
  width: 48px;
  flex-shrink: 0;
  text-align: right;
  padding-right: 12px;
  color: #6b6b6b;
  user-select: none;
}

.line-content {
  flex: 1;
  text-align: left;
}
</style>

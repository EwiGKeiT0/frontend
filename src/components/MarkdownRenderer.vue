<template>
  <div class="markdown-content" v-html="renderedMarkdown" @click="handleClick"></div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { marked } from 'marked'
import katex from 'katex'
import 'katex/dist/katex.min.css'

interface Props {
  content: string
}

const props = defineProps<Props>()

const emit = defineEmits(['link-click'])

// 配置marked选项
marked.setOptions({
  breaks: true, // 支持换行
  gfm: true, // 支持GitHub风格的markdown
})

// 处理LaTeX数学公式的函数
const processLatex = (text: string): string => {
  // 处理块级数学公式 $$...$$
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (match, formula) => {
    try {
      return katex.renderToString(formula.trim(), {
        displayMode: true,
        throwOnError: false
      })
    } catch (error) {
      console.error('LaTeX渲染错误:', error)
      return match // 如果渲染失败，返回原始内容
    }
  })
  
  // 处理行内数学公式 $...$
  text = text.replace(/\$([^$]+?)\$/g, (match, formula) => {
    try {
      return katex.renderToString(formula.trim(), {
        displayMode: false,
        throwOnError: false
      })
    } catch (error) {
      console.error('LaTeX渲染错误:', error)
      return match // 如果渲染失败，返回原始内容
    }
  })
  
  return text
}

const renderedMarkdown = computed(() => {
  try {
    // 先处理LaTeX公式
    const processedContent = processLatex(props.content)
    // 然后渲染Markdown
    return marked(processedContent)
  } catch (error) {
    console.error('Markdown渲染错误:', error)
    return props.content // 如果渲染失败，返回原始内容
  }
})

// 处理链接点击事件
const handleClick = (event: Event) => {
  const target = event.target as HTMLElement
  if (target.tagName === 'A') {
    event.preventDefault()
    const href = target.getAttribute('href')
    if (href) {
      // 检查是否是教材链接格式
      const match = href.match(/textbook:(\d+)/)
      if (match) {
        emit('link-click', { view: 'textbook', param: match[1] })
      } else {
        // 其他链接处理
        emit('link-click', { view: 'external', param: href })
      }
    }
  }
}
</script>

<style scoped>
.markdown-content {
  line-height: 1.6;
  color: #333;
  text-align: left;
}

/* 标题样式 */
.markdown-content :deep(h1) {
  font-size: 1.5em;
  font-weight: bold;
  margin: 1em 0 0.5em 0;
  color: #2c3e50;
  border-bottom: 2px solid #3498db;
  padding-bottom: 0.3em;
}

.markdown-content :deep(h2) {
  font-size: 1.3em;
  font-weight: bold;
  margin: 0.8em 0 0.4em 0;
  color: #34495e;
  border-bottom: 1px solid #bdc3c7;
  padding-bottom: 0.2em;
}

.markdown-content :deep(h3) {
  font-size: 1.1em;
  font-weight: bold;
  margin: 0.6em 0 0.3em 0;
  color: #2c3e50;
}

.markdown-content :deep(h4) {
  font-size: 1em;
  font-weight: bold;
  margin: 0.5em 0 0.2em 0;
  color: #34495e;
}

.markdown-content :deep(h5),
.markdown-content :deep(h6) {
  font-size: 0.9em;
  font-weight: bold;
  margin: 0.4em 0 0.2em 0;
  color: #34495e;
}

/* 段落样式 */
.markdown-content :deep(p) {
  margin: 0.5em 0;
  line-height: 1.6;
}

/* 列表样式 */
.markdown-content :deep(ul),
.markdown-content :deep(ol) {
  margin: 0.5em 0;
  padding-left: 1.5em;
}

.markdown-content :deep(li) {
  margin: 0.2em 0;
  line-height: 1.5;
}

/* 强调样式 */
.markdown-content :deep(strong),
.markdown-content :deep(b) {
  font-weight: bold;
  color: #2c3e50;
}

.markdown-content :deep(em),
.markdown-content :deep(i) {
  font-style: italic;
  color: #7f8c8d;
}

/* 代码样式 */
.markdown-content :deep(code) {
  background-color: #f8f9fa;
  border: 1px solid #e9ecef;
  border-radius: 3px;
  padding: 0.2em 0.4em;
  font-family: 'Courier New', Courier, monospace;
  font-size: 0.9em;
  color: #e74c3c;
}

.markdown-content :deep(pre) {
  background-color: #f8f9fa;
  border: 1px solid #e9ecef;
  border-radius: 6px;
  padding: 1em;
  margin: 0.5em 0;
  overflow-x: auto;
}

.markdown-content :deep(pre code) {
  background: none;
  border: none;
  padding: 0;
  color: #2c3e50;
}

/* 引用样式 */
.markdown-content :deep(blockquote) {
  border-left: 4px solid #3498db;
  margin: 0.5em 0;
  padding: 0.5em 1em;
  background-color: #f8f9fa;
  color: #555;
}

/* 分隔线样式 */
.markdown-content :deep(hr) {
  border: none;
  border-top: 2px solid #bdc3c7;
  margin: 1em 0;
}

/* 链接样式 */
.markdown-content :deep(a) {
  color: #3498db;
  text-decoration: underline;
  cursor: pointer;
}

.markdown-content :deep(a:hover) {
  color: #2980b9;
}

/* 表格样式 */
.markdown-content :deep(table) {
  border-collapse: collapse;
  width: 100%;
  margin: 0.5em 0;
}

.markdown-content :deep(th),
.markdown-content :deep(td) {
  border: 1px solid #bdc3c7;
  padding: 0.5em;
  text-align: left;
}

.markdown-content :deep(th) {
  background-color: #ecf0f1;
  font-weight: bold;
}

/* 在聊天气泡中的特殊样式调整 */
.message.bot .markdown-content {
  color: #333;
}

.message.bot .markdown-content :deep(a) {
  color: #409eff;
  font-weight: bold;
}

.message.bot .markdown-content :deep(a:hover) {
  color: #79bbff;
}

/* 确保markdown内容在聊天气泡中正确显示 */
.markdown-content {
  word-wrap: break-word;
  overflow-wrap: break-word;
}

/* 调整标题在聊天气泡中的间距 */
.markdown-content :deep(h1),
.markdown-content :deep(h2),
.markdown-content :deep(h3),
.markdown-content :deep(h4),
.markdown-content :deep(h5),
.markdown-content :deep(h6) {
  margin-top: 0.8em;
  margin-bottom: 0.4em;
}

.markdown-content :deep(h1:first-child),
.markdown-content :deep(h2:first-child),
.markdown-content :deep(h3:first-child),
.markdown-content :deep(h4:first-child),
.markdown-content :deep(h5:first-child),
.markdown-content :deep(h6:first-child) {
  margin-top: 0;
}

/* 调整段落间距 */
.markdown-content :deep(p:first-child) {
  margin-top: 0;
}

.markdown-content :deep(p:last-child) {
  margin-bottom: 0;
}

/* LaTeX数学公式样式 */
.markdown-content :deep(.katex-display) {
  margin: 1em 0;
  text-align: center;
}

.markdown-content :deep(.katex) {
  font-size: 1.1em;
}

/* 确保数学公式在思考过程中也正确显示 */
.thought-content .markdown-content :deep(.katex-display) {
  margin: 0.5em 0;
}

.thought-content .markdown-content :deep(.katex) {
  font-size: 1em;
}
</style>

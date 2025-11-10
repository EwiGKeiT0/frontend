import type { ChatRequest, ChatResponse } from '../types'

const CHAPTER_PAGE_MAP: Record<number, number> = {
  1: 11, 2: 34, 3: 51, 4: 80, 5: 111, 6: 134, 7: 155, 
  8: 173, 9: 195, 10: 209, 11: 227, 12: 244, 13: 254, 
  14: 274, 15: 294, 16: 312
};

// 真实后端API配置
const API_CONFIG = {
  baseURL: '/api', // 使用相对路径，通过Vite代理到后端
  timeout: 1000 // 1秒超时，RAG处理可能需要更长时间
}

// 真实API请求
const REAL_CHAT_API = {
  getChatResponse: async (data: ChatRequest, onChunk: (chunk: Partial<ChatResponse>) => void): Promise<ChatResponse> => {
    console.log('Sending chat message to backend:', data)

    const controller = new AbortController()
    let timeoutId: ReturnType<typeof setTimeout> | undefined

    const refreshTimeout = () => {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId)
      }
      timeoutId = setTimeout(() => controller.abort(), API_CONFIG.timeout)
    }

    const clearActiveTimeout = () => {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId)
        timeoutId = undefined
      }
    }

    try {
      refreshTimeout()

      const response = await fetch(`${API_CONFIG.baseURL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
        signal: controller.signal
      })

      refreshTimeout()

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      // 如果是流式响应
      if (response.headers.get('Content-Type')?.includes('text/event-stream')) {
        const reader = response.body!.getReader()
        const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let fullAnswer = ''
    let finalResponse: ChatResponse = { thought: '', answer: '', documents: [], codes: [] }

        while (true) {
          refreshTimeout()
          const { done, value } = await reader.read()
          refreshTimeout()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const jsonStr = line.substring(6)
              if (jsonStr === '[DONE]') {
                console.log('Stream finished.')
                finalResponse.answer = fullAnswer;
                return finalResponse;
              }

              try {
                const chunk = JSON.parse(jsonStr)
                if (chunk.error) {
                  throw new Error(chunk.error)
                }

                const aggregatedChunk: Partial<ChatResponse> = {}

                if (typeof chunk.thought === 'string') {
                  finalResponse.thought = chunk.thought;
                  aggregatedChunk.thought = chunk.thought;
                }

                if (Array.isArray(chunk.documents)) {
                  finalResponse.documents = chunk.documents;
                  aggregatedChunk.documents = chunk.documents;
                }

                if (data.useCodeRetrieval && Array.isArray(chunk.codes)) {
                  finalResponse.codes = chunk.codes;
                  aggregatedChunk.codes = chunk.codes;
                }

                if (aggregatedChunk.thought || aggregatedChunk.documents || aggregatedChunk.codes) {
                  onChunk(aggregatedChunk);
                }

                if (typeof chunk.answer === 'string') {
                  fullAnswer = chunk.answer;
                  onChunk({ answer: chunk.answer });
                }

                if (typeof chunk.answer_chunk === 'string') {
                  fullAnswer += chunk.answer_chunk;
                  onChunk({ answer: chunk.answer_chunk });
                }
              } catch (e) {
                console.error('Error parsing stream chunk:', e)
              }
            }
          }
        }
        finalResponse.answer = fullAnswer;
        if (!data.useCodeRetrieval) {
          finalResponse.codes = []
        }
        return finalResponse;
      } else {
        // 处理非流式JSON响应
        refreshTimeout()
        const result = await response.json()
        if (result.code !== 200) {
          throw new Error(result.message || 'API请求失败')
        }
        console.log('Real backend response (non-stream):', result.data)
        const fullResponse = result.data as ChatResponse
        if (!data.useCodeRetrieval) {
          fullResponse.codes = []
        }
        return fullResponse
      }
      
    } catch (error) {
      console.error('API请求失败:', error)
      console.log('回退到模拟响应')
      // Mock API doesn't support streaming, so we simulate it.
      const mockResponse = await MOCK_CHAT_API.getChatResponse(data)
      if (!data.useCodeRetrieval) {
        mockResponse.codes = []
      }
      onChunk(mockResponse)
      return mockResponse
    } finally {
      clearActiveTimeout()
    }
  }
}

// 模拟后端响应（作为备用）
const MOCK_CHAT_API = {
  getChatResponse: (data: ChatRequest): Promise<ChatResponse> => {
    console.log('Using mock response for:', data)
    return new Promise((resolve) => {
      setTimeout(() => {
        const docs = [];
        if (data.useRag) {
          // 生成第一个文档
          const chapter1 = Math.floor(Math.random() * 16) + 1;
          const pageInChapter1 = Math.floor(Math.random() * 10) + 1;
          const source1 = `ch${chapter1}.pdf`;
          docs.push({ source: source1, page: pageInChapter1, content: '这是第一个文档的摘要...' });

          // 生成第二个文档
          const chapter2 = Math.floor(Math.random() * 16) + 1;
          const pageInChapter2 = Math.floor(Math.random() * 10) + 1;
          const source2 = `ch${chapter2}.pdf`;
          docs.push({ source: source2, page: pageInChapter2, content: '这是第二个文档的摘要...' });
        }

        const response: ChatResponse = {
          thought: `### **AI思考过程**

用户输入是 "${data.userInput}"。RAG模式为 ${data.useRag ? '开启' : '关闭'}。
代码检索模式为 ${data.useCodeRetrieval ? '开启' : '关闭'}。

**分析步骤：**
1. **理解问题**：用户询问关于"${data.userInput}"的内容
2. **检索策略**：${data.useRag ? '使用RAG检索相关文档' : '直接基于知识库回答'}
3. **回答规划**：需要提供准确、详细的回答

**处理结果：**
- 问题类型：${data.userInput.includes('进程') ? '进程管理相关' : '一般性问题'}
- 回答策略：${data.useRag ? '结合检索文档' : '直接回答'}
- 代码策略：${data.useCodeRetrieval ? '允许引用代码片段' : '不返回代码引用'}`,
          answer: `### **回答内容**

这是对"${data.userInput}"的详细回答。

<think>
我需要仔细分析用户的问题"${data.userInput}"。

**分析过程：**
1. 首先理解问题的核心概念
2. 确定相关的知识点范围
3. 考虑如何组织回答结构
4. 确保回答的准确性和完整性

**回答策略：**
- 提供清晰的定义
- 给出具体的例子
- 说明实际应用场景
- 如果有多个方面，要分层次说明
</think>

**主要内容：**
- 核心概念解释
- 相关知识点说明
- 实际应用场景

**补充说明：**
这个回答基于${data.useRag ? 'RAG检索的文档' : 'AI知识库'}生成，确保信息的准确性。${data.useCodeRetrieval ? ' 同时包含了相关的代码参考。' : ' 当前未包含代码引用。'}`,
          documents: docs,
          codes: data.useCodeRetrieval
            ? [{ path: 'kernel/sched/core.c', startLine: 120, endLine: 200 }]
            : []
        }

        console.log('Mock backend response:', response)
        resolve(response)
      }, 1500)
    })
  }
}

export const chatbotApi = {
  getChatResponse: async (data: ChatRequest, onChunk: (chunk: Partial<ChatResponse>) => void): Promise<ChatResponse> => {
    // 使用真实API，如果失败则回退到模拟API
    const response = await REAL_CHAT_API.getChatResponse(data, onChunk)

    if (!data.useCodeRetrieval) {
      response.codes = []
    }

    // 流式处理结束后，response是完整的聚合响应
    // 现在可以安全地附加参考文献
    if (data.useRag && response.documents.length > 0) {
      const references = response.documents
        .map((doc) => {
          const match = doc.source.match(/ch(\d+)\.pdf/)
          if (match) {
            const chapter = parseInt(match[1], 10)
            const basePage = CHAPTER_PAGE_MAP[chapter] || 0
            
            // 计算finalPage：pageRange的起点 + 10
            let finalPage = basePage + doc.page - 1
            if (doc.pageRange) {
              // 解析pageRange，例如 "79-84" 或 "79"
              const pageRangeMatch = doc.pageRange.match(/(\d+)(?:-(\d+))?/)
              if (pageRangeMatch) {
                const startPage = parseInt(pageRangeMatch[1], 10)
                finalPage = startPage + 10
              }
            }
            
            console.log('Chapter:', chapter, 'BasePage:', basePage, 'DocPage:', doc.page, 'PageRange:', doc.pageRange, 'FinalPage:', finalPage)
            
            // 使用pageRange信息，如果存在则显示页码范围，否则显示单页
            const pageInfo = doc.pageRange ? `第${doc.pageRange}页` : `第${doc.page}页`
            return `[教材第${chapter}章${pageInfo}](textbook:${finalPage})`
          }
          return null
        })
        .filter((ref) => ref !== null)

      if (references.length > 0) {
        const referenceText = ` 您可以参考 ${references.join('、')} 获取更多信息。`
        response.answer += referenceText
        // 也将引用块发送到UI
        onChunk({ answer: referenceText })
      }
    }

    return response
  },

  // 新增：清空对话历史
  clearConversation: async (): Promise<void> => {
    try {
      const response = await fetch(`${API_CONFIG.baseURL}/conversation/clear`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5000)
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const result = await response.json()
      
      if (result.code !== 200) {
        throw new Error(result.message || '清空对话失败')
      }

      console.log('对话历史已清空')
    } catch (error) {
      console.error('清空对话历史失败:', error)
    }
  },

  // 新增：获取对话摘要
  getConversationSummary: async (): Promise<string> => {
    try {
      const response = await fetch(`${API_CONFIG.baseURL}/conversation/summary`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5000)
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const result = await response.json()
      
      if (result.code !== 200) {
        throw new Error(result.message || '获取对话摘要失败')
      }

      return result.data.summary || '无对话记录'
    } catch (error) {
      console.error('获取对话摘要失败:', error)
      return '获取对话摘要失败'
    }
  },

  // 新增：更新相似度阈值
  updateSimilarityThreshold: async (threshold: number): Promise<boolean> => {
    try {
      const response = await fetch(`${API_CONFIG.baseURL}/config/similarity-threshold`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ threshold }),
        signal: AbortSignal.timeout(5000)
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const result = await response.json()
      
      if (result.code !== 200) {
        throw new Error(result.message || '更新相似度阈值失败')
      }

      console.log('相似度阈值已更新为:', threshold)
      return true
    } catch (error) {
      console.error('更新相似度阈值失败:', error)
      return false
    }
  },

  // 新增：获取RAG系统信息
  getRagInfo: async (): Promise<any> => {
    try {
      const response = await fetch(`${API_CONFIG.baseURL}/rag/info`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5000)
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const result = await response.json()
      
      if (result.code !== 200) {
        throw new Error(result.message || '获取RAG信息失败')
      }

      return result.data
    } catch (error) {
      console.error('获取RAG信息失败:', error)
      return null
    }
  }
}

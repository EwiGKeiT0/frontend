import { studentApi } from '../api/student'
import { chatbotApi } from '../api/chatbot'
import { auth } from './auth'
import type { Question, ChatRequest, ChatResponse } from '../types'

// API调用辅助函数
export const apiHelper = {
  // 提交答案的完整流程
  submitAnswer: async (data: {
    questionId: string
    studentId: string
    selectedOption: string
    questionContent?: string
    questionOptions?: any[]
    correctAnswer?: string
    knowledgePoint?: string
    questionType?: string
  }) => {
    const user = auth.getUser()
    if (!user) {
      throw new Error('用户未登录')
    }

    try {
      const response = await studentApi.submitAnswer({
        questionId: data.questionId,
        studentId: data.studentId,
        selectedOption: data.selectedOption,
        questionContent: data.questionContent,
        questionOptions: data.questionOptions,
        correctAnswer: data.correctAnswer,
        knowledgePoint: data.knowledgePoint,
        questionType: data.questionType
      })
      
      return response
    } catch (error) {
      console.error('提交答案失败:', error)
      throw error
    }
  },

  // 获取解析的完整流程
  getExplanation: async (question: Question, selectedOption: string) => {
    const user = auth.getUser()
    if (!user) {
      throw new Error('用户未登录')
    }

    try {
      const response = await studentApi.getExplanation({
        questionId: question.id.toString(), // 转换为string
        studentId: user.username,
        selectedOption
      })
      
      return response.explanation
    } catch (error) {
      console.error('获取解析失败:', error)
      throw error
    }
  },

  // 获取推荐题目
  getRecommendedQuestions: async (knowledgePoints?: string[]) => {
    const user = auth.getUser()
    if (!user) {
      throw new Error('用户未登录')
    }

    try {
      const questions = await studentApi.getRecommendedQuestions(
        user.username,
        knowledgePoints
      )
      
      return questions
    } catch (error) {
      console.error('获取推荐题目失败:', error)
      throw error
    }
  },

  // 获取薄弱知识点
  getWeakKnowledgePoints: async () => {
    const user = auth.getUser()
    if (!user) {
      throw new Error('用户未登录')
    }

    try {
      const weakPoints = await studentApi.getWeakKnowledgePoints(user.username)
      return weakPoints
    } catch (error) {
      console.error('获取薄弱知识点失败:', error)
      throw error
    }
  },

  // 发送聊天消息
  sendChatMessage: async (
    userInput: string,
    useRag: boolean,
  useCodeRetrieval: boolean,
    onChunk: (chunk: Partial<ChatResponse>) => void
  ): Promise<ChatResponse> => {
    const user = auth.getUser()
    if (!user) {
      throw new Error('用户未登录')
    }

    try {
  const requestData: ChatRequest = { userInput, useRag, useCodeRetrieval }
      const response = await chatbotApi.getChatResponse(requestData, onChunk)
      return response
    } catch (error) {
      console.error('发送聊天消息失败:', error)
      throw error
    }
  }
}

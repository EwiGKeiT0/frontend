/**
 * 全局类型定义
 */

// 用户角色类型
export type UserRole = 'student'

// 答题相关类型
export interface QuestionOption {
  key: string
  text: string
}

export interface Question {
  id: number
  title: string
  description?: string
  type: string
  options: QuestionOption[]
  correctAnswer: string
  explanation: string
  knowledgePoint: string
}

export interface AnswerResult {
  questionId: number
  selectedAnswer: string
  isCorrect: boolean
  knowledgePoint: string
}

// 知识点相关类型
export interface KnowledgePoint {
  id: string
  name: string
}

export interface WeakKnowledgePoint extends KnowledgePoint {
  description: string
  score: number
}

// 学生相关类型
export interface Student {
  id: string
  name: string
  class: string
  scores: number[]
  totalQuestions: number
  correctRate: number
  lastActive: string
}

// 用户相关类型
export interface User {
  token: string
  role: UserRole
  username: string
}

// 统计数据类型
export interface Statistics {
  totalStudents: number
  completedQuestions: number
  averageScore: number
  activeStudents: number
}

// API响应类型
export interface ApiResponse<T = any> {
  code: number
  message: string
  data: T
}

// 分页类型
export interface Pagination {
  current: number
  pageSize: number
  total: number
}

export interface PaginatedData<T> {
  list: T[]
  pagination: Pagination
}

// 题库相关类型
export interface ImageInfo {
  path: string
  type: string
}

export interface DbQuestion {
  id: string
  chapter: number
  question_number: string
  content: string
  has_images: boolean
  matched_images: ImageInfo[]
  image_count: number
  content_with_images: string
}

export interface Metadata {
  title: string
  description: string
  total_questions: number
  questions_with_images: number
  total_images: number
  chapters: number[]
  created_at: string
  version: string
  format: string
}

export interface QuestionBank {
  metadata: Metadata
  questions: DbQuestion[]
}

// Chatbot相关类型
export interface ChatRequest {
  userInput: string
  useRag: boolean
  useCodeRetrieval: boolean
}

export interface RetrievedDocument {
  // 根据后端实际返回的文档结构定义
  source: string // e.g., "ch1.pdf"
  page: number
  content: string
  chapter?: number // 从source中提取的章节号
  finalPage?: number // 在textbook.pdf中的最终页码
  pageRange?: string // 页码范围信息
}

export interface CodeReference {
  path: string
  startLine: number
  endLine: number
  description?: string
}

export interface ChatResponse {
  thought: string
  answer?: string // 改为可选，因为答案是流式传输的
  documents: RetrievedDocument[]
  codes?: CodeReference[]
}

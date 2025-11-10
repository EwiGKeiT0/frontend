<template>
  <div class="pdf-preview" v-if="source">
    <div class="preview-header">
      <div class="info">
        <span class="title">教材预览</span>
        <span class="page-info">第 {{ page }} 页</span>
      </div>
      <el-button size="small" type="primary" @click="viewDetails">跳转至该页</el-button>
    </div>
    <div class="preview-body">
      <div class="pdf-wrapper">
        <vue-pdf-embed
          class="pdf-viewer"
          :source="source"
          :page="page"
          :scale="renderScale"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { defineProps, defineEmits, computed } from 'vue';
import VuePdfEmbed from 'vue-pdf-embed';

const props = defineProps<{
  source: string;
  page: number;
  maxScale?: number;
}>();

const emit = defineEmits(['view-details']);

const viewDetails = () => {
  emit('view-details');
};

const DEFAULT_MAX_SCALE = 2.5;
const renderScale = computed(() => props.maxScale ?? DEFAULT_MAX_SCALE);
</script>

<style scoped>
.pdf-preview {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  box-sizing: border-box;
  padding: 12px;
  gap: 12px;
  background-color: #f8fafc;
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

.title {
  font-weight: 600;
  color: #0369a1;
  font-size: 16px;
}

.page-info {
  font-size: 13px;
  color: #475569;
}

.preview-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.pdf-wrapper {
  flex: 1;
  min-height: 0;
  overflow: auto;
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  background-color: #ffffff;
}

:deep(.pdf-viewer) {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px;
  box-sizing: border-box;
}

:deep(.pdf-viewer canvas) {
  width: 100% !important;
  height: auto !important;
}
</style>

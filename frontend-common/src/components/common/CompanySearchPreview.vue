<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from "vue";

import {
  companySearchPreviewTarget,
} from "../../composables/companySearchPreviewTarget";

import "./CompanySearchPreview.css";

defineProps<{
  columns?: string[];
  rows?: string[][];
  totalCount?: number;
  loading?: boolean;
  error?: string;
}>();

const previewTarget = ref<HTMLElement | null>(null);

onMounted(() => {
  companySearchPreviewTarget.value = previewTarget.value;
});

onBeforeUnmount(() => {
  if (
    companySearchPreviewTarget.value === previewTarget.value
  ) {
    companySearchPreviewTarget.value = null;
  }
});
</script>

<template>
  <div class="company-search-preview">
    <div
      ref="previewTarget"
      class="company-preview-live-target"
      inert
    />
  </div>
</template>

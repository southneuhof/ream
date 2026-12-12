<script setup lang="ts">
import type { Master, MasterKind } from '@carta/contracts'
import { Detail, Icon } from '@southneuhof/loom'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import { masterDetail } from '../master-resources'

defineProps<{ kind: MasterKind; record: Master; language: string }>()
</script>

<template>
  <Dialog>
    <DialogTrigger as-child>
      <IconButton variant="standard" aria-label="Detail" title="Detail">
        <Icon name="eye" size="base" />
      </IconButton>
    </DialogTrigger>
    <DialogContent show-close>
      <DialogHeader>
        <DialogTitle>{{ record.title }}</DialogTitle>
        <DialogDescription>{{ language }}</DialogDescription>
      </DialogHeader>
      <Detail v-bind="masterDetail(kind, record)" />
    </DialogContent>
  </Dialog>
</template>

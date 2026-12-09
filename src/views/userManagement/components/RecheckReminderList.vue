<template>
    <div class="recheck-reminder-card">
        <div class="card-header" @click="expand = !expand">
            <div class="title-row">
                <div class="title-bold">
                    <el-icon class="icon-warning">
                        <Bell />
                    </el-icon>
                    <span class="title">复查时间提醒</span>
                </div>
                <div class="title-desc">仅提醒当前数据范围内需要复查的用户，提醒后从待办中移除。</div>

            </div>

            <div class="alert-actions">
                <el-tag size="small" type="info">{{ total }} 位用户</el-tag>
                <el-icon class="collapse-icon">
                    <ArrowRight v-if="!expand" />
                    <ArrowDown v-else />
                </el-icon>
            </div>
        </div>

        <div v-show="expand" class="list-wrap">
            <div v-for="item in list" :key="item.id" class="reminder-item">
                <div class="item-left">
                    <div>
                        <div class="name-row">
                            <span class="name">{{ item.patientName }}</span>
                        </div>
                        <div class="hospital-dept">{{ item.hospitalName }} · {{ item.departmentName }}</div>
                    </div>
                    <el-tag size="small" class="time-tag">复查：{{ item.recheckTime }}</el-tag>

                    <div class="tip-text">{{ item.precautions || '' }}</div>
                </div>
                <div class="item-right">
                    <el-button size="small" @click="handleViewDetail(item)">查看详情</el-button>
                    <el-button size="small" type="dark" :loading="loadingMap[item.id]"
                        @click="handleRemind(item)">提醒复查</el-button>
                </div>
            </div>
            <el-empty v-if="list.length === 0" description="暂无待提醒复查用户" :image-size="70" />
        </div>
    </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Bell, ArrowDown, ArrowRight } from '@element-plus/icons-vue'
import { getRecheckReminders, updateRecheckRemindersById } from '@/api/index.js'
import { displayText, toPage } from '@/utils/index.js'

const emit = defineEmits(['view-detail'])

const expand = ref(false)
const list = ref([])
const total = ref(0)
const loadingMap = ref({})

const fetchList = async () => {
    try {
        const res = await getRecheckReminders({ page: 1, pageSize: 100 })
        const page = toPage(res)
        list.value = page.list.map((item) => ({
            ...item,
            id: String(item.patientId ?? item.id ?? ''),
            patientId: String(item.patientId ?? item.id ?? ''),
            patientName: displayText(item.patientName ?? item.name),
            hospitalName: displayText(item.hospitalName ?? item.hospital),
            departmentName: displayText(item.departmentName ?? item.department),
            recheckTime: displayText(item.recheckTime),
            precautions: item.precautions || item.remark || ''
        }))
        total.value = page.total || list.value.length
    } catch (err) {
        ElMessage.error(err?.message || '加载复查提醒列表失败')
    }
}

const handleRemind = async (item) => {
    loadingMap.value[item.id] = true
    try {
        await updateRecheckRemindersById(item.id, {
            markRecheckReminded: true,
            recheckTime: item.recheckTime
        })
        ElMessage.success('提醒成功，该用户已移出待办')
        await fetchList()
    } catch (err) {
        ElMessage.error(err?.message || '标记提醒失败')
    } finally {
        loadingMap.value[item.id] = false
    }
}

const handleViewDetail = (row) => {
    emit('view-detail', { ...row, id: row.patientId })
}

onMounted(() => {
    fetchList()
})
</script>

<style scoped>
.recheck-reminder-card {
    border: 1px solid #e6edf7;
    border-radius: 10px;
    padding: 16px 20px;
    background: #ffffff;
    margin-bottom: 16px;
}

.card-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
}

.title-row {
    display: flex;
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
    font-size: 18px;
    /* font-weight: 600; */
    color: #222;
}

.title-bold {
    display: flex;
    align-items: center;
    /* flex-direction: column; */
    gap: 5px;
}

.icon-warning {
    color: #409eff;
    font-size: 18px;
}

.desc {
    color: #666;
    font-size: 13px;
    margin-top: 4px;
}

.arrow-expand {
    cursor: pointer;
    color: #999;
    font-size: 18px;
}

.list-wrap {
    margin-top: 16px;
}

.reminder-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border: 1px solid #f0f4fa;
    border-radius: 10px;
    padding: 14px 16px;
    margin-bottom: 10px;
    gap: 12px;
}

.item-left {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 20px;
}

.name-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 4px;
}

.name {
    font-size: 15px;
    font-weight: 500;
}

.time-tag {
    background: #e8f3ff;
    color: #2563eb;
    border: none;
}

.hospital-dept {
    font-size: 13px;
    color: #777;
    margin-bottom: 6px;
}

.tip-text {
    font-size: 13px;
    color: #444;
}

.item-right {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
}

.title-row .title {
    font-size: 15px;
}

.title-desc {
    font-size: 12px;
    color: #9ca3af;
}

.alert-actions {
    display: flex;
    align-items: center;
    gap: 8px;
}
</style>

<template>
  <div class="calendar-overlay" @click.self="emit('close')">
    <div class="calendar-panel">
      <div class="calendar-header">
        <button class="cal-nav-btn" @click="prevMonth">
          <Icon icon="lucide:chevron-left" width="16" height="16" />
        </button>
        <span class="cal-month-label">{{ year }}年 {{ month }}月</span>
        <div class="cal-header-right">
          <button class="cal-nav-btn" @click="nextMonth">
            <Icon icon="lucide:chevron-right" width="16" height="16" />
          </button>
          <button class="cal-close-btn" @click="emit('close')">
            <Icon icon="lucide:x" width="14" height="14" />
          </button>
        </div>
      </div>
      <div class="calendar-weekdays">
        <span v-for="w in weeks" :key="w" class="weekday">{{ w }}</span>
      </div>
      <div class="calendar-grid">
        <button
          v-for="(cell, i) in cells"
          :key="i"
          class="cal-cell"
          :class="{
            'cal-today': cell.isToday,
            'cal-other-month': !cell.isCurrentMonth,
            'cal-has-note': cell.hasNote
          }"
          @click="cell.isCurrentMonth && selectDate(cell.dateStr)"
        >
          <span class="cal-day">{{ cell.day }}</span>
          <span v-if="cell.hasNote" class="cal-dot"></span>
        </button>
      </div>
      <div class="calendar-footer">
        <button class="cal-today-btn" @click="goToday">今天</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Icon } from '@iconify/vue'

const emit = defineEmits<{
  close: []
  select: [date: string]
}>()

const weeks = ['日', '一', '二', '三', '四', '五', '六']

const now = new Date()
const year = ref(now.getFullYear())
const month = ref(now.getMonth() + 1)

const noteDates = ref<Set<string>>(new Set())

async function loadMonthNotes() {
  try {
    const dates = await window.api.daily.listMonth(year.value, month.value)
    noteDates.value = new Set(dates)
  } catch {
    noteDates.value = new Set()
  }
}

interface Cell {
  day: number
  dateStr: string
  isToday: boolean
  isCurrentMonth: boolean
  hasNote: boolean
}

const cells = computed<Cell[]>(() => {
  const y = year.value
  const m = month.value
  const firstDay = new Date(y, m - 1, 1).getDay()
  const daysInMonth = new Date(y, m, 0).getDate()
  const daysInPrev = new Date(y, m - 1, 0).getDate()

  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  const result: Cell[] = []

  for (let i = firstDay - 1; i >= 0; i--) {
    const d = daysInPrev - i
    const ds = `${y}-${String(m - 1 || 12).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    if (m === 1) {
      const ds2 = `${y - 1}-12-${String(d).padStart(2, '0')}`
      result.push({ day: d, dateStr: ds2, isToday: false, isCurrentMonth: false, hasNote: noteDates.value.has(ds2) })
    } else {
      result.push({ day: d, dateStr: ds, isToday: false, isCurrentMonth: false, hasNote: noteDates.value.has(ds) })
    }
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    result.push({
      day: d,
      dateStr: ds,
      isToday: ds === todayStr,
      isCurrentMonth: true,
      hasNote: noteDates.value.has(ds)
    })
  }

  const remaining = 42 - result.length
  for (let d = 1; d <= remaining; d++) {
    const ds = `${y}-${String(m + 1 > 12 ? 1 : m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    if (m === 12) {
      const ds2 = `${y + 1}-01-${String(d).padStart(2, '0')}`
      result.push({ day: d, dateStr: ds2, isToday: false, isCurrentMonth: false, hasNote: noteDates.value.has(ds2) })
    } else {
      result.push({ day: d, dateStr: ds, isToday: false, isCurrentMonth: false, hasNote: noteDates.value.has(ds) })
    }
  }

  return result
})

function prevMonth() {
  if (month.value === 1) {
    month.value = 12
    year.value--
  } else {
    month.value--
  }
  loadMonthNotes()
}

function nextMonth() {
  if (month.value === 12) {
    month.value = 1
    year.value++
  } else {
    month.value++
  }
  loadMonthNotes()
}

function goToday() {
  year.value = now.getFullYear()
  month.value = now.getMonth() + 1
  loadMonthNotes()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  emit('select', todayStr)
}

function selectDate(dateStr: string) {
  emit('select', dateStr)
}

onMounted(() => {
  loadMonthNotes()
})
</script>

<style scoped>
.calendar-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-calendar);
  background: transparent;
}

.calendar-panel {
  position: absolute;
  top: calc(var(--titlebar-height) + 4px);
  left: calc(10px + 4px);
  width: calc(var(--sidebar-width) - 8px);
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  padding: 14px;
  z-index: calc(var(--z-calendar) + 1);
}

.calendar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.cal-nav-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  transition: all 0.12s;
}

.cal-nav-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.cal-month-label {
  font-size: var(--fs-13);
  font-weight: 600;
  color: var(--text-primary);
  user-select: none;
}

.cal-header-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.cal-close-btn {
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
  transition: all 0.12s;
}

.cal-close-btn:hover {
  background: var(--bg-hover);
  color: var(--text-secondary);
}

.calendar-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
  margin-bottom: 4px;
}

.weekday {
  text-align: center;
  font-size: var(--fs-11);
  color: var(--text-tertiary);
  padding: 4px 0;
  user-select: none;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}

.cal-cell {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 32px;
  border-radius: var(--radius-xs);
  font-size: var(--fs-12);
  color: var(--text-secondary);
  transition: all 0.1s;
  cursor: default;
}

.cal-cell.cal-other-month {
  color: var(--text-tertiary);
  opacity: 0.4;
  pointer-events: none;
}

.cal-cell:hover:not(.cal-other-month) {
  background: var(--bg-hover);
}

.cal-cell.cal-today {
  background: var(--accent);
  color: var(--text-inverse);
  font-weight: 600;
  border-radius: var(--radius-sm);
}

.cal-cell.cal-today:hover {
  background: var(--accent-hover);
}

.cal-day {
  line-height: 1;
}

.cal-dot {
  position: absolute;
  bottom: 2px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent);
}

.cal-cell.cal-today .cal-dot {
  background: var(--text-inverse);
}

.calendar-footer {
  margin-top: 10px;
  display: flex;
  justify-content: center;
}

.cal-today-btn {
  font-size: var(--fs-12);
  padding: 4px 16px;
  border-radius: var(--radius-sm);
  background: var(--bg-secondary);
  color: var(--text-secondary);
  transition: all 0.12s;
}

.cal-today-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.calendar-panel { top:calc(var(--titlebar-height) + 10px);left:22px;width:272px;padding:16px;border-radius:14px;border-color:var(--border-color-subtle);box-shadow:var(--shadow-lg); }
.calendar-header { margin-bottom:14px; }
.cal-month-label { font-size:13px; }
.calendar-weekdays { margin-bottom:7px; }
.weekday { font-size:10px; }
.calendar-grid { gap:4px; }
.cal-cell { height:34px;border-radius:9px; }
.cal-cell.cal-today { background:var(--accent-light);color:var(--accent); }
.cal-cell.cal-today .cal-dot { background:var(--accent); }
.calendar-footer { justify-content:flex-start;padding-top:10px;border-top:1px solid var(--border-color-subtle); }
.cal-today-btn { padding:6px 12px;color:var(--accent);background:transparent; }
</style>

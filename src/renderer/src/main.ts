import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './assets/styles/main.css'
import './assets/styles/themes/pine.css'
import './assets/styles/themes/steel.css'

// 首帧先按默认预设（松林）上色，避免等待设置加载期间闪白屏；
// settings store 加载完成后由 applyTheme() 校正为用户实际选择
document.documentElement.setAttribute('data-theme-preset', 'pine')
document.documentElement.setAttribute(
  'data-theme-mode',
  window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
)

const app = createApp(App)
app.use(createPinia())
app.mount('#app')

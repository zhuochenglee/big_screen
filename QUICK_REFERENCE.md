# 🎨 界面优化快速参考

## 📚 新增的 CSS 变量

### 使用方法
在你的 CSS 或 HTML 中直接使用这些变量：

```css
/* 使用间距变量 */
.my-element {
  padding: var(--space-lg);
  margin: var(--space-md);
}

/* 使用圆角变量 */
.my-card {
  border-radius: var(--radius-md);
}

/* 使用阴影变量 */
.my-panel {
  box-shadow: var(--shadow-lg);
}

/* 使用过渡变量 */
.my-button {
  transition: var(--transition-base);
}
```

---

## 🎯 常用设计令牌

### 间距系统
```css
--space-xs: 4px;    /* 最小间距 */
--space-sm: 8px;    /* 小间距 */
--space-md: 12px;   /* 中等间距 */
--space-lg: 16px;   /* 大间距 */
--space-xl: 24px;   /* 超大间距 */
--space-2xl: 32px;  /* 最大间距 */
```

### 圆角系统
```css
--radius-sm: 8px;    /* 小圆角 */
--radius-md: 12px;   /* 中圆角 */
--radius-lg: 16px;   /* 大圆角 */
--radius-xl: 20px;   /* 超大圆角 */
--radius-full: 9999px; /* 完全圆角 */
```

### 阴影系统
```css
--shadow-sm: 0 2px 8px rgba(0, 0, 0, 0.2);
--shadow-md: 0 4px 16px rgba(0, 0, 0, 0.3);
--shadow-lg: 0 8px 24px rgba(0, 0, 0, 0.4);
--shadow-xl: 0 12px 32px rgba(0, 0, 0, 0.5);
```

### 过渡系统
```css
--transition-fast: 150ms cubic-bezier(0.4, 0, 0.2, 1);
--transition-base: 250ms cubic-bezier(0.4, 0, 0.2, 1);
--transition-slow: 350ms cubic-bezier(0.4, 0, 0.2, 1);
```

---

## 🎬 动画类

### 数据更新高亮
在 JavaScript 中为元素添加类：

```javascript
// 当数据更新时
element.classList.add('data-updated');

// 动画结束后移除
setTimeout(() => {
  element.classList.remove('data-updated');
}, 600);
```

### 效果
元素会闪烁青色光晕，持续 0.6 秒

---

## 📱 响应式断点

### 断点列表
```css
/* 超大屏 */
@media (min-width: 1920px) { }

/* 大屏 */
@media (min-width: 1600px) and (max-width: 1919px) { }

/* 平板横屏 */
@media (min-width: 1024px) and (max-width: 1199px) { }

/* 平板竖屏 */
@media (max-width: 1023px) { }

/* 手机横屏 */
@media (max-width: 767px) { }

/* 手机竖屏 */
@media (max-width: 479px) { }
```

### 布局变化
- **1920px+**: 3列网格，大间距
- **1024-1199px**: 2列网格
- **<1023px**: 单列布局
- **<767px**: 2列指标卡片
- **<479px**: 单列指标卡片

---

## 💡 实用技巧

### 1. 创建玻璃态卡片
```css
.glass-card {
  background: rgba(14, 22, 42, 0.75);
  backdrop-filter: blur(12px) saturate(180%);
  border: 1px solid rgba(99, 148, 255, 0.22);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}
```

### 2. 创建渐变边框
```css
.gradient-border {
  background: linear-gradient(rgba(10, 18, 32, 0.95), rgba(10, 18, 32, 0.95)) padding-box,
              linear-gradient(135deg, rgba(88, 166, 255, 0.3), rgba(48, 242, 209, 0.2)) border-box;
  border: 1px solid transparent;
}
```

### 3. 添加悬停效果
```css
.hover-card {
  transition: var(--transition-base);
  will-change: transform;
}

.hover-card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-md);
}
```

### 4. 使用等宽数字
```css
.metric-value {
  font-variant-numeric: tabular-nums;
}
```

---

## 🎨 配色方案

### 主题色
```css
--accent: #30f2d1;        /* 青色 - 主要强调色 */
--accent-strong: #58a6ff; /* 蓝色 - 次要强调色 */
--warn: #ffb347;          /* 橙色 - 警告 */
--danger: #ff6b4a;        /* 红色 - 危险 */
--ok: #43f4b3;            /* 绿色 - 正常 */
```

### 使用场景
- **青色**: 关键数据、主要按钮
- **蓝色**: 次要信息、边框
- **橙色**: 警告状态
- **红色**: 危险/报警
- **绿色**: 正常/成功

---

## 🚀 性能优化建议

### 1. 使用 will-change
```css
.animated-element {
  will-change: transform;
}
```

### 2. 优先使用 transform 和 opacity
```css
/* 好 ✅ */
.element {
  transform: translateY(-4px);
  opacity: 0.8;
}

/* 避免 ❌ */
.element {
  top: -4px;
  visibility: hidden;
}
```

### 3. 合理使用 backdrop-filter
```css
/* 仅在需要时使用 */
.glass-panel {
  backdrop-filter: blur(12px);
}
```

---

## 📖 示例代码

### 创建一个优化的指标卡片
```html
<div class="metric">
  <p>瞬时流量</p>
  <h3>3,680</h3>
  <span class="unit">Nm³/h</span>
</div>
```

### 添加数据更新动画
```javascript
function updateMetric(element, newValue) {
  element.textContent = newValue;
  element.classList.add('data-updated');
  setTimeout(() => {
    element.classList.remove('data-updated');
  }, 600);
}
```

### 响应式图片
```html
<picture>
  <source media="(min-width: 1920px)" srcset="image-large.jpg">
  <source media="(min-width: 1024px)" srcset="image-medium.jpg">
  <img src="image-small.jpg" alt="描述">
</picture>
```

---

## 🔍 调试技巧

### 查看当前断点
```javascript
// 在浏览器控制台运行
console.log('视口宽度:', window.innerWidth);
```

### 测试响应式
1. 打开 Chrome DevTools (F12)
2. 点击设备工具栏图标 (Ctrl+Shift+M)
3. 选择不同设备或自定义尺寸

### 检查动画性能
1. 打开 Chrome DevTools
2. 切换到 Performance 标签
3. 录制页面交互
4. 查看 FPS 和渲染时间

---

## 📝 最佳实践

### 1. 保持一致性
- 使用设计令牌而不是硬编码值
- 遵循命名规范
- 保持代码组织结构

### 2. 渐进增强
- 先确保基础功能
- 再添加高级特性
- 考虑浏览器兼容性

### 3. 性能优先
- 避免过度动画
- 合理使用 GPU 加速
- 监控性能指标

### 4. 可访问性
- 保持足够的颜色对比度
- 支持键盘导航
- 提供替代文本

---

## 🎯 快速检查清单

优化后的页面应该：
- ✅ 使用设计令牌系统
- ✅ 有玻璃态面板效果
- ✅ 指标卡片有渐变边框
- ✅ 悬停时有上浮动画
- ✅ 在所有设备上正常显示
- ✅ 动画流畅（60fps）
- ✅ 字体清晰易读
- ✅ 报警有脉动效果

---

**需要帮助？** 查看 [`OPTIMIZATION_LOG.md`](./OPTIMIZATION_LOG.md) 了解详细的优化记录。

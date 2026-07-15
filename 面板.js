// ==UserScript==
// @name         面板收纳盒
// @namespace    https://github.com/yourname
// @version      1.0
// @description  将酒馆所有面板收纳到悬浮窗，标签切换
// @author       你
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const PLUGIN_NAME = '面板收纳盒';
    const WIDGET_ID = 'panel-box-widget';
    const STYLE_ID = 'panel-box-style';

    // 定义要收集的面板选择器及其显示名称
    // 根据酒馆实际DOM结构调整，常见面板ID/类
    const PANEL_SELECTORS = [
        { selector: '#character-editor-panel', label: '角色编辑' },
        { selector: '#world-info-panel', label: '世界信息' },
        { selector: '#extensions-panel', label: '扩展' },
        { selector: '#instruct-mode-panel', label: '指令模式' },
        { selector: '#user-settings-panel', label: '用户设置' },
        // 如有其他面板，可自行添加，例如 '#text-export-panel' 等
    ];

    // 存储面板元素和对应的原始父级（以便恢复）
    let panelMap = new Map();

    // ========== 样式 ==========
    function injectStyles() {
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #${WIDGET_ID} {
                position: fixed;
                z-index: 99999;
                user-select: none;
                font-family: sans-serif;
                font-size: 14px;
            }
            #${WIDGET_ID} .fab-btn {
                width: 48px;
                height: 48px;
                border: none;
                border-radius: 50%;
                background: linear-gradient(135deg, #6366f1, #8b5cf6);
                color: #fff;
                font-size: 24px;
                cursor: pointer;
                box-shadow: 0 4px 12px rgba(99,102,241,0.4);
                display: flex;
                align-items: center;
                justify-content: center;
                transition: transform 0.2s;
            }
            #${WIDGET_ID} .fab-btn:hover {
                transform: scale(1.05);
            }
            #${WIDGET_ID} .panel-container {
                display: none;
                width: min(500px, 90vw);
                height: min(600px, 80vh);
                background: #1e293b;
                border-radius: 12px;
                border: 1px solid #475569;
                box-shadow: 0 20px 60px rgba(0,0,0,0.6);
                overflow: hidden;
                flex-direction: column;
                margin-top: 8px;
            }
            #${WIDGET_ID} .panel-container.open {
                display: flex;
            }
            #${WIDGET_ID} .tabs {
                display: flex;
                background: #0f172a;
                padding: 4px 4px 0 4px;
                gap: 2px;
                flex-wrap: wrap;
                border-bottom: 1px solid #334155;
            }
            #${WIDGET_ID} .tab {
                padding: 8px 14px;
                border-radius: 8px 8px 0 0;
                background: #1e293b;
                color: #94a3b8;
                cursor: pointer;
                font-size: 13px;
                font-weight: 500;
                transition: background 0.2s, color 0.2s;
                border: none;
                flex: 0 0 auto;
            }
            #${WIDGET_ID} .tab.active {
                background: #334155;
                color: #f1f5f9;
            }
            #${WIDGET_ID} .tab:hover {
                background: #334155;
                color: #e2e8f0;
            }
            #${WIDGET_ID} .panel-content {
                flex: 1;
                overflow: auto;
                padding: 8px;
                background: #1e293b;
            }
            #${WIDGET_ID} .panel-content > * {
                width: 100%;
                height: 100%;
                overflow: auto;
                background: inherit;
            }
            .panel-box-placeholder {
                display: none;
            }
        `;
        document.head.appendChild(style);
    }

    // ========== 悬浮窗UI ==========
    function createWidget() {
        const widget = document.createElement('div');
        widget.id = WIDGET_ID;

        // 浮动按钮
        const fab = document.createElement('button');
        fab.className = 'fab-btn';
        fab.textContent = '📦';
        fab.title = '打开面板收纳盒';
        widget.appendChild(fab);

        // 面板容器
        const container = document.createElement('div');
        container.className = 'panel-container';
        widget.appendChild(container);

        // 标签栏
        const tabsBar = document.createElement('div');
        tabsBar.className = 'tabs';
        container.appendChild(tabsBar);

        // 内容区
        const content = document.createElement('div');
        content.className = 'panel-content';
        container.appendChild(content);

        document.body.appendChild(widget);

        return { widget, fab, container, tabsBar, content };
    }

    // ========== 收集面板并移动 ==========
    function collectPanels() {
        // 清空之前的映射
        panelMap.clear();

        PANEL_SELECTORS.forEach(({ selector, label }) => {
            const el = document.querySelector(selector);
            if (!el) return;

            // 保存原始父级和兄弟节点（用于恢复），但此处只移动
            const parent = el.parentNode;
            const nextSibling = el.nextSibling;

            // 将面板隐藏（移动前先克隆？不，直接移动）
            // 但要确保面板功能正常，保留事件监听
            // 为防重复移动，先标记
            if (el.dataset.panelBoxMoved === 'true') return;

            // 存储信息
            panelMap.set(el, {
                label,
                parent,
                nextSibling,
                originalDisplay: el.style.display,
            });

            // 从原位置移除（但保留在DOM中，只是移动到容器内）
            // 注意：直接移动会触发一些初始化事件，但通常没问题
            // 为了避免闪烁，先隐藏
            el.style.display = 'none';
            el.dataset.panelBoxMoved = 'true';

            // 实际移动将在激活标签时进行，这里只记录，不移动
            // 或者为了简化，我们移动所有面板到容器，然后通过显示/隐藏切换
            // 但移动后可能破坏布局，所以更好的做法是：不移动，而是复制或创建iframe？
            // 简单方案：将面板直接移动到容器内，并显示当前激活的面板。
            // 但面板原本的位置可能会空出，影响布局。可以通过占位符或保留位置。
            // 这里我们使用占位div，保持高度？或者干脆不移除，而是隐藏原面板，在容器内显示克隆？
            // 但克隆可能导致事件失效。移动更可靠。
            // 我们选择移动，但为了防止布局变化，可以在原位置添加一个占位元素，保持高度。
        });
    }

    // 更稳健的方式：等待面板加载完成后再收集
    function waitForPanels() {
        return new Promise(resolve => {
            // 多次尝试，因为面板可能是动态加载的
            let attempts = 0;
            const interval = setInterval(() => {
                const allExist = PANEL_SELECTORS.every(({ selector }) => document.querySelector(selector));
                if (allExist || attempts > 20) {
                    clearInterval(interval);
                    resolve();
                }
                attempts++;
            }, 300);
        });
    }

    // ========== 切换标签 ==========
    function switchTab(panelEl, contentEl, tabsBar, activeTabBtn) {
        // 隐藏所有面板
        const allPanels = contentEl.querySelectorAll('.panel-box-panel');
        allPanels.forEach(p => p.style.display = 'none');

        // 显示当前面板
        if (panelEl) {
            panelEl.style.display = '';
            // 确保面板在容器内
            if (!contentEl.contains(panelEl)) {
                contentEl.appendChild(panelEl);
            }
        }

        // 更新标签激活状态
        tabsBar.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
        if (activeTabBtn) activeTabBtn.classList.add('active');
    }

    // ========== 初始化 ==========
    async function init() {
        injectStyles();
        const { widget, fab, container, tabsBar, content } = createWidget();

        // 等待面板加载
        await waitForPanels();

        // 收集所有面板元素
        const panels = [];
        PANEL_SELECTORS.forEach(({ selector, label }) => {
            const el = document.querySelector(selector);
            if (el && !el.dataset.panelBoxMoved) {
                panels.push({ el, label });
                el.dataset.panelBoxMoved = 'true';
                // 暂时隐藏原面板，防止重复显示
                el.style.display = 'none';
                // 移动前，将其从原位置移除并放入一个占位（可选）
                // 但我们直接移动，并保留原位置占位？为了视觉不乱，我们添加一个占位div保持高度
                const placeholder = document.createElement('div');
                placeholder.className = 'panel-box-placeholder';
                placeholder.style.height = el.offsetHeight + 'px';
                placeholder.style.width = el.offsetWidth + 'px';
                placeholder.style.backgroundColor = 'transparent';
                el.parentNode.insertBefore(placeholder, el);
                el.parentNode.removeChild(el);
                // 存储占位以便恢复
                el.dataset.placeholderId = placeholder.id || (placeholder.id = 'pb-placeholder-' + Date.now() + Math.random());
            }
        });

        // 如果没有面板，提示
        if (panels.length === 0) {
            content.textContent = '没有找到可收纳的面板，请检查选择器。';
            container.classList.add('open');
            fab.textContent = '⚠️';
            return;
        }

        // 将面板放入容器（但初始全部隐藏）
        panels.forEach(({ el, label }) => {
            // 将面板添加到内容区，并隐藏
            content.appendChild(el);
            el.style.display = 'none';
            el.classList.add('panel-box-panel');

            // 创建标签
            const tab = document.createElement('button');
            tab.className = 'tab';
            tab.textContent = label;
            tab.dataset.panelId = label;
            tabsBar.appendChild(tab);

            // 点击标签切换
            tab.addEventListener('click', () => {
                // 隐藏所有面板
                content.querySelectorAll('.panel-box-panel').forEach(p => p.style.display = 'none');
                // 显示对应面板
                el.style.display = '';
                // 激活标签
                tabsBar.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                // 触发resize事件，让面板自适应
                window.dispatchEvent(new Event('resize'));
            });
        });

        // 默认激活第一个面板
        if (panels.length > 0) {
            const firstPanel = panels[0].el;
            const firstTab = tabsBar.querySelector('.tab');
            firstPanel.style.display = '';
            firstTab.classList.add('active');
        }

        // 悬浮按钮点击切换展开/收起
        fab.addEventListener('click', () => {
            const isOpen = container.classList.contains('open');
            if (isOpen) {
                container.classList.remove('open');
                fab.textContent = '📦';
            } else {
                container.classList.add('open');
                fab.textContent = '✖';
                // 刷新面板尺寸
                container.querySelector('.panel-content').dispatchEvent(new Event('scroll'));
            }
        });

        // 拖动功能 (简化，只拖动整体)
        let dragData = null;
        const onDragStart = (e) => {
            if (e.target.closest('.tab') || e.target.closest('.panel-content')) return;
            const rect = widget.getBoundingClientRect();
            dragData = {
                offsetX: e.clientX - rect.left,
                offsetY: e.clientY - rect.top,
            };
            widget.style.cursor = 'grabbing';
            e.preventDefault();
        };
        const onDragMove = (e) => {
            if (!dragData) return;
            let left = e.clientX - dragData.offsetX;
            let top = e.clientY - dragData.offsetY;
            // 边界限制
            left = Math.max(0, Math.min(window.innerWidth - widget.offsetWidth, left));
            top = Math.max(0, Math.min(window.innerHeight - widget.offsetHeight, top));
            widget.style.left = left + 'px';
            widget.style.top = top + 'px';
        };
        const onDragEnd = () => {
            if (dragData) {
                dragData = null;
                widget.style.cursor = 'default';
                // 保存位置（可存localStorage）
                try {
                    const rect = widget.getBoundingClientRect();
                    localStorage.setItem('panelBoxPosition', JSON.stringify({ left: rect.left, top: rect.top }));
                } catch(e) {}
            }
        };

        widget.addEventListener('mousedown', onDragStart);
        document.addEventListener('mousemove', onDragMove);
        document.addEventListener('mouseup', onDragEnd);

        // 恢复位置
        try {
            const pos = JSON.parse(localStorage.getItem('panelBoxPosition'));
            if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
                widget.style.left = pos.left + 'px';
                widget.style.top = pos.top + 'px';
            } else {
                // 默认右下角
                widget.style.right = '20px';
                widget.style.bottom = '20px';
            }
        } catch(e) {
            widget.style.right = '20px';
            widget.style.bottom = '20px';
        }

        console.log(`[${PLUGIN_NAME}] 已初始化，共收纳 ${panels.length} 个面板。`);
    }

    // 确保DOM加载完成
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();

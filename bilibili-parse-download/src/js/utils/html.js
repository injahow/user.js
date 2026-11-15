
// 消息内容按不可信处理：只留标签/属性白名单，移除脚本、事件处理器和危险 URL
const ALLOWED_TAGS = new Set([
    'a', 'abbr', 'article', 'aside', 'b', 'blockquote', 'br', 'button',
    'caption', 'code', 'dd', 'del', 'details', 'div', 'dl', 'dt', 'em',
    'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'header', 'hr', 'i', 'img', 'input', 'ins', 'kbd', 'label', 'li',
    'main', 'mark', 'nav', 'ol', 'option', 'p', 'pre', 's', 'section',
    'select', 'small', 'span', 'strong', 'sub', 'summary', 'sup', 'table',
    'tbody', 'td', 'textarea', 'tfoot', 'th', 'thead', 'time', 'tr', 'u',
    'ul'
])

// 这些标签会同子节点一起删除，其他未知标签则解包保留文本
const DROP_WITH_CONTENT = new Set([
    'applet', 'audio', 'base', 'canvas', 'embed', 'form', 'frame',
    'frameset', 'iframe', 'link', 'math', 'meta', 'noscript', 'object',
    'portal', 'script', 'source', 'style', 'svg', 'template', 'track',
    'video'
])

const GLOBAL_ATTRS = new Set([
    'class', 'dir', 'hidden', 'id', 'lang', 'role', 'style', 'title'
])

const TAG_ATTRS = {
    a: new Set(['download', 'href', 'hreflang', 'referrerpolicy', 'rel', 'target', 'type']),
    button: new Set(['disabled', 'name', 'type', 'value']),
    del: new Set(['cite', 'datetime']),
    details: new Set(['open']),
    img: new Set(['alt', 'decoding', 'height', 'loading', 'referrerpolicy', 'src', 'width']),
    input: new Set([
        'autocomplete', 'checked', 'disabled', 'inputmode', 'max', 'maxlength',
        'min', 'minlength', 'name', 'pattern', 'placeholder', 'readonly',
        'required', 'size', 'step', 'type', 'value'
    ]),
    ins: new Set(['cite', 'datetime']),
    label: new Set(['for']),
    ol: new Set(['reversed', 'start', 'type']),
    option: new Set(['disabled', 'label', 'selected', 'value']),
    select: new Set(['disabled', 'multiple', 'name', 'required', 'size']),
    td: new Set(['abbr', 'colspan', 'headers', 'rowspan', 'scope']),
    textarea: new Set([
        'cols', 'disabled', 'maxlength', 'minlength', 'name', 'placeholder',
        'readonly', 'required', 'rows', 'wrap'
    ]),
    th: new Set(['abbr', 'colspan', 'headers', 'rowspan', 'scope']),
    time: new Set(['datetime']),
    ul: new Set(['type'])
}

const ALLOWED_INPUT_TYPES = new Set([
    'checkbox', 'number', 'password', 'radio', 'search', 'tel', 'text'
])

const SAFE_REL_TOKENS = new Set(['external', 'nofollow', 'noopener', 'noreferrer'])

const BLOCKED_STYLE_PROPS = new Set(['behavior', 'content', 'inset', 'position', 'z-index'])

const ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}

// 日志只记录真正被移除/清理的内容，避免正常的 HTML 序列化差异产生噪音。
const MAX_LOG_ITEMS = 20

function createChangeLog() {
    return { count: 0, items: [] }
}

function recordChange(log, change) {
    if (!log) {
        return
    }
    log.count += 1
    if (log.items.length < MAX_LOG_ITEMS) {
        log.items.push(change)
    }
}

// 转义 HTML 特殊字符（含引号），适用于文本和属性值。
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ESCAPE_MAP[char])
}

function sanitizeUrl(value) {
    const raw = String(value ?? '').trim()
    if (!raw) {
        return ''
    }
    // 浏览器会忽略协议中的控制字符/空白，因此先压缩再判断
    const compact = raw.replace(/[\u0000-\u0020\u00a0\u2028\u2029]+/g, '').toLowerCase()
    if (/^(?:javascript|vbscript|data|blob|filesystem):/.test(compact)) {
        return ''
    }
    try {
        const base = (typeof document !== 'undefined' && document.baseURI) || 'https://www.bilibili.com/'
        const url = new URL(raw, base)
        if (['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) {
            return raw
        }
    } catch (err) {
        // URL 无效：继续往下走，最终删除该属性
    }
    return ''
}

function sanitizeStyle(value, log, tag) {
    const declarations = []
    for (const declaration of String(value ?? '').split(';')) {
        const separator = declaration.indexOf(':')
        if (separator <= 0) {
            continue
        }
        const prop = declaration.slice(0, separator).trim().toLowerCase()
        const val = declaration.slice(separator + 1).trim()
        if (!prop || !val) {
            continue
        }
        if (!/^[a-z-]+$/.test(prop)) {
            recordChange(log, { type: 'style', tag, property: prop, reason: '非法样式属性' })
            continue
        }
        if (BLOCKED_STYLE_PROPS.has(prop)) {
            recordChange(log, { type: 'style', tag, property: prop, reason: '禁止的样式属性' })
            continue
        }
        if (/(?:expression|javascript:|vbscript:|url\s*\(|@import|behavior|binding|content\s*:)/i.test(val)) {
            recordChange(log, { type: 'style', tag, property: prop, reason: '不安全的样式值' })
            continue
        }
        declarations.push(`${prop}:${val}`)
    }
    return declarations.join(';')
}

function sanitizeAttributes(element, tag, log) {
    const allowed = TAG_ATTRS[tag]
    const removeAttr = (attribute, reason) => {
        element.removeAttribute(attribute.name)
        recordChange(log, {
            type: 'attribute',
            tag,
            attribute: attribute.name.toLowerCase(),
            reason
        })
    }

    for (const attribute of Array.from(element.attributes)) {
        const name = attribute.name.toLowerCase()
        const value = attribute.value

        if (name.startsWith('on')) {
            removeAttr(attribute, '事件处理器')
            continue
        }

        const isGlobal = GLOBAL_ATTRS.has(name) || name.startsWith('aria-')
        if (!isGlobal && !(allowed && allowed.has(name))) {
            removeAttr(attribute, '不在属性白名单')
            continue
        }

        if (name === 'style') {
            const style = sanitizeStyle(value, log, tag)
            if (style) {
                element.setAttribute('style', style)
            } else {
                element.removeAttribute('style')
            }
            continue
        }

        if (name === 'id') {
            if (!/^[A-Za-z][\w:.-]*$/.test(value)) {
                removeAttr(attribute, '非法 id')
            }
            continue
        }

        if (name === 'href' || name === 'src') {
            const url = sanitizeUrl(value)
            if (url) {
                element.setAttribute(name, url)
            } else {
                removeAttr(attribute, value ? '不安全的 URL' : '空 URL')
            }
            continue
        }

        if (name === 'target') {
            if (value !== '_blank' && value !== '_self') {
                removeAttr(attribute, '非法 target')
            }
            continue
        }

        if (name === 'rel') {
            const originalTokens = value.split(/\s+/).filter(Boolean)
            const tokens = originalTokens.filter(token => SAFE_REL_TOKENS.has(token.toLowerCase()))
            if (!tokens.length) {
                removeAttr(attribute, '不安全的 rel')
            } else {
                if (tokens.length !== originalTokens.length) {
                    recordChange(log, {
                        type: 'attribute',
                        tag,
                        attribute: name,
                        reason: '过滤了不安全的 rel 值'
                    })
                }
                element.setAttribute('rel', tokens.join(' '))
            }
            continue
        }

        if (name === 'type' && tag === 'input') {
            const type = value.toLowerCase()
            if (!ALLOWED_INPUT_TYPES.has(type)) {
                removeAttr(attribute, '不允许的 input type')
            }
            continue
        }

        if ((name === 'width' || name === 'height') && tag === 'img' && !/^\d{1,4}$/.test(value)) {
            removeAttr(attribute, '非法图片尺寸')
        }
    }

    if (tag === 'a' && element.getAttribute('target') === '_blank') {
        const tokens = new Set((element.getAttribute('rel') || '').split(/\s+/).filter(Boolean))
        tokens.add('noopener')
        tokens.add('noreferrer')
        element.setAttribute('rel', [...tokens].join(' '))
    }
}

function removeNode(parent, node) {
    if (node.parentNode === parent) {
        parent.removeChild(node)
    }
}

function sanitizeChildren(parent, log) {
    for (const node of Array.from(parent.childNodes)) {
        if (node.nodeType === 3) { // 文本节点
            continue
        }
        if (node.nodeType !== 1) { // 注释、CDATA、处理指令
            recordChange(log, { type: 'node', nodeType: node.nodeType, reason: '非元素节点' })
            removeNode(parent, node)
            continue
        }

        const tag = node.tagName.toLowerCase()
        if (!ALLOWED_TAGS.has(tag)) {
            if (DROP_WITH_CONTENT.has(tag)) {
                recordChange(log, { type: 'tag', tag, action: 'remove', reason: '危险或特殊标签' })
                removeNode(parent, node)
                continue
            }
            // 无害的未知标签解包，但要先清洗其子节点
            recordChange(log, { type: 'tag', tag, action: 'unwrap', reason: '不在标签白名单' })
            sanitizeChildren(node, log)
            for (const child of Array.from(node.childNodes)) {
                parent.insertBefore(child, node)
            }
            removeNode(parent, node)
            continue
        }

        sanitizeAttributes(node, tag, log)
        sanitizeChildren(node, log)
    }
}

function createContainer() {
    if (typeof document === 'undefined') {
        return null
    }
    if ('content' in document.createElement('template')) {
        const template = document.createElement('template')
        return {
            root: template.content,
            parse: value => { template.innerHTML = value },
            serialize: () => {
                const container = document.createElement('div')
                for (const child of Array.from(template.content.childNodes)) {
                    container.appendChild(child)
                }
                return container.innerHTML
            }
        }
    }
    const doc = document.implementation.createHTMLDocument('')
    return {
        root: doc.body,
        parse: value => { doc.body.innerHTML = value },
        serialize: () => doc.body.innerHTML
    }
}

/**
 * 使用标签/属性白名单清洗不可信 HTML
 * @param {*} html
 * @returns {string} 清洗后的 HTML
 */
function sanitizeHtml(html) {
    if (html === null || html === undefined || html === '') {
        return ''
    }
    const value = String(html)
    const container = createContainer()
    if (!container) {
        return escapeHtml(value)
    }
    const log = createChangeLog()
    container.parse(value)
    sanitizeChildren(container.root, log)
    const sanitized = container.serialize()
    if (log.count) {
        const items = log.items.slice()
        if (log.count > items.length) {
            items.push(`……另有 ${log.count - items.length} 处已省略`)
        }
        console.warn(`[HTML 清洗] 已处理 ${log.count} 处不可信内容`, items)
    }
    return sanitized
}

export {
    sanitizeHtml,
    sanitizeStyle,
    sanitizeUrl
}

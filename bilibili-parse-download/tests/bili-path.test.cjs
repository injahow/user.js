const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { test } = require('node:test')
const vm = require('node:vm')

// Load common.js without pulling in the md5 runtime library.
const commonModule = new vm.SourceTextModule(readFileSync(resolve(__dirname, '../src/js/utils/common.js'), 'utf8'))

const ready = (async () => {
    await commonModule.link(specifier => new vm.SourceTextModule(
        specifier === './runtime-lib'
            ? 'export function md5() { return "" }'
            : 'throw new Error("Unexpected import: " + specifier)'
    ))
    await commonModule.evaluate()
    return commonModule.namespace.biliPath
})()

function withPath(pathname, fn) {
    const had = Object.prototype.hasOwnProperty.call(globalThis, 'location')
    const prev = globalThis.location
    globalThis.location = { pathname }
    try {
        return fn()
    } finally {
        if (had) {
            globalThis.location = prev
        } else {
            delete globalThis.location
        }
    }
}

test('strips the locale prefix from bilibili routes', async () => {
    const biliPath = await ready
    const cases = [
        ['/zh-Hans/video/BV18ZKh6xEDc/', '/video/BV18ZKh6xEDc/'],
        ['/zh-Hant/video/BV1xx411c7mD', '/video/BV1xx411c7mD'],
        ['/en-US/video/av170001', '/video/av170001'],
        ['/zh-Hans/bangumi/play/ep123456', '/bangumi/play/ep123456'],
        ['/zh-Hant/bangumi/play/ss28747', '/bangumi/play/ss28747'],
        ['/en-US/list/123456', '/list/123456'],
        ['/zh-Hans/festival/2024', '/festival/2024'],
        ['/zh-Hans/cheese/play/ep9988', '/cheese/play/ep9988'],
        ['/zh-Hans/cheese/play/ss7766', '/cheese/play/ss7766']
    ]
    for (const [input, expected] of cases) {
        withPath(input, () => assert.equal(biliPath(), expected, input))
    }
})

test('keeps paths that have no locale prefix untouched', async () => {
    const biliPath = await ready
    const cases = [
        ['/video/BV18ZKh6xEDc', '/video/BV18ZKh6xEDc'],
        ['/bangumi/play/ss28747', '/bangumi/play/ss28747'],
        ['/cheese/play/ss123', '/cheese/play/ss123'],
        ['/list/ml123', '/list/ml123'],
        ['/festival/2024', '/festival/2024']
    ]
    for (const [input, expected] of cases) {
        withPath(input, () => assert.equal(biliPath(), expected, input))
    }
})

test('does not mistake regular directories for a locale prefix', async () => {
    const biliPath = await ready
    // /read/, /space/, /account/ 等业务目录不能被当成语言段吃掉
    const cases = [
        '/zh-Hans/read/cv123456',
        '/en-US/account/history',
        '/zh-Hans/space/123456',
        '/ja/opus/123456',
        '/read/cv123456'
    ]
    for (const input of cases) {
        withPath(input, () => assert.equal(biliPath(), input, input))
    }
})

test('falls back to / for an empty pathname', async () => {
    const biliPath = await ready
    withPath('', () => assert.equal(biliPath(), '/'))
    withPath('/', () => assert.equal(biliPath(), '/'))
})

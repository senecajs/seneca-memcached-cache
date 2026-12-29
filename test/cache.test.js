/* Copyright (c) 2012-2026 Richard Rodger, MIT License */
'use strict'

// run memcached for this to work!

const { describe, test } = require('node:test')
const Assert = require('node:assert/strict')

const PluginValidator = require('seneca-plugin-validator')
const Plugin = require('..')

var Seneca = require('seneca')

// Connection settings: defaults match docker-compose.yml (npm run services:up).
var MEMCACHED_HOST = process.env.SENECA_TEST_MEMCACHED_HOST || '127.0.0.1'
var MEMCACHED_PORT = process.env.SENECA_TEST_MEMCACHED_PORT || '11311'
var plugin_options = { servers: [MEMCACHED_HOST + ':' + MEMCACHED_PORT] }

var seneca = Seneca().test().quiet().use(Plugin, plugin_options)

var standard = require('@seneca/cache-test')

test('validate', PluginValidator(Plugin, module))

describe('memcached', function () {
  test('basic', function (t, done) {
    standard.basictest(seneca, done)
  })

  test('init', function (t, done) {
    seneca.act('role:cache,cmd:delete', { key: 'a1' })
    seneca.act('role:cache,cmd:delete', { key: 'c1' })
    seneca.act('role:cache,cmd:delete', { key: 'd1' })
    done()
  })

  test('set1', function (t, done) {
    seneca.act(
      'role:cache,cmd:set',
      { key: 'a1', val: 'b1' },
      function (err, out) {
        check(done, function () {
          Assert.ok(null == err)
          Assert.equal(out.key, 'a1')
        })
      }
    )
  })

  test('get1', function (t, done) {
    seneca.act('role:cache,cmd:get', { key: 'a1' }, function (err, out) {
      check(done, function () {
        Assert.ok(null == err)
        Assert.equal(out.value, 'b1')
      })
    })
  })

  test('set2', function (t, done) {
    seneca.act(
      'role:cache,cmd:set',
      { key: 'c1', val: 0 },
      function (err, out) {
        check(done, function () {
          Assert.ok(null == err)
          Assert.ok(out.key, 'c1')
        })
      }
    )
  })

  test('incr1', function (t, done) {
    seneca.act(
      'role:cache,cmd:incr',
      { key: 'c1', val: 1 },
      function (err, out) {
        check(done, function () {
          Assert.ok(null == err)
          Assert.equal(out.value, 1)
        })
      }
    )
  })

  test('get2', function (t, done) {
    seneca.act('role:cache,cmd:get', { key: 'c1' }, function (err, out) {
      check(done, function () {
        Assert.ok(null == err)
        Assert.equal(out.value, 1)
      })
    })
  })

  test('incr2', function (t, done) {
    seneca.act(
      'role:cache,cmd:incr',
      { key: 'c1', val: 1 },
      function (err, out) {
        check(done, function () {
          Assert.ok(null == err)
          Assert.equal(out.value, 2)
        })
      }
    )
  })

  test('get3', function (t, done) {
    seneca.act('role:cache,cmd:get', { key: 'c1' }, function (err, out) {
      check(done, function () {
        Assert.ok(null == err)
        Assert.equal(out.value, 2)
      })
    })
  })

  test('delete', function (t, done) {
    seneca.act('role:cache,cmd:delete', { key: 'c1' }, function (err, out) {
      check(done, function () {
        Assert.ok(null == err)
        Assert.equal(out.key, 'c1')
      })
    })
  })

  test('add', function (t, done) {
    seneca.act(
      'role:cache,cmd:add',
      { key: 'd1', val: 'e1' },
      function (err, out) {
        check(done, function () {
          Assert.ok(null == err)
          Assert.equal(out.key, 'd1')
        })
      }
    )
  })

  test("won't add if key already exists", function (t, done) {
    seneca.act(
      'role:cache,cmd:add',
      { key: 'd1', val: 'e2' },
      function (err, out) {
        check(done, function () {
          Assert.ok(err)
        })
      }
    )
  })

  test('noop if key does not exist', function (t, done) {
    seneca.act('role:cache,cmd:delete', { key: 'zzz' }, function (err, out) {
      check(done, function () {
        Assert.ok(null == err)
        Assert.equal(out.key, 'zzz')
      })
    })
  })

  test("won't incr unless value is an integer", function (t, done) {
    seneca.act(
      'role:cache,cmd:incr',
      { key: 'd1', val: 1 },
      function (err, out) {
        check(done, function () {
          Assert.ok(err)
        })
      }
    )
  })

  test('append and prepend', async () => {
    const p = 'plugin:memcached-cache'
    const key = 'concat'
    await seneca.post(p + ',cmd:set', { key, val: 'b' })
    const appended = await seneca.post(p + ',cmd:append', { key, val: 'c' })
    const prepended = await seneca.post(p + ',cmd:prepend', { key, val: 'a' })
    Assert.equal(appended.key, key)
    Assert.equal(prepended.key, key)
    Assert.equal((await seneca.post(p + ',cmd:get', { key })).value, 'abc')
  })

  test('close', async () => {
    var seneca = Seneca().test().quiet().use(Plugin, plugin_options)

    await seneca.ready()
    var mi = await seneca.post('role:cache,get:native')
    var ended = false
    var end = mi.end
    mi.end = function () {
      ended = true
      return end.apply(this, arguments)
    }
    await seneca.close()
    Assert.ok(ended, 'memcached connection was not closed')
  })

  test('close shared instance', async () => {
    await seneca.close()
  })
})

// Run the assertions of a reply callback and end the test with their
// result. An assertion that throws inside a Seneca callback could otherwise
// be swallowed by Seneca and only show up as a timeout.
function check(done, assertions) {
  try {
    assertions()
  } catch (e) {
    return done(e)
  }
  done()
}

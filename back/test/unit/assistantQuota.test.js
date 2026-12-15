import test from 'node:test'
import assert from 'node:assert/strict'
import { quotaRules, reserveAssistantQuota, boundedHistory } from '../../src/services/assistantQuota.js'
import { paymentDetail, paypalProduction, mercadoPagoSandbox } from '../../src/services/paymentDiagnostics.js'

test('payment environment names and sanitized provider reason', () => {
  assert.equal(paypalProduction('live'), true)
  assert.equal(paypalProduction('production'), true)
  assert.equal(paypalProduction('sandbox'), false)
  assert.equal(mercadoPagoSandbox(undefined, 'TEST-example'), true)
  assert.equal(mercadoPagoSandbox('sandbox', 'APP_USR-example'), true)
  assert.throws(() => mercadoPagoSandbox('production', 'TEST-example'))
  assert.equal(paymentDetail('cc_rejected_bad_filled_security_code'), 'cc_rejected_bad_filled_security_code')
  assert.equal(paymentDetail('secret value'), null)
})

test('assistant quota separates global and per-user UTC minute and day budgets', () => {
  const a = quotaRules(2, Date.parse('2026-12-07T23:59:59Z'), {})
  const b = quotaRules(3, Date.parse('2026-12-08T00:00:00Z'), {})
  assert.deepEqual(a.map(x => x.max), [100,10,20,3])
  assert.notEqual(a[2].key, b[2].key)
  assert.equal(b[0].start.toISOString(), '2026-12-08T00:00:00.000Z')
  assert.equal(quotaRules(2, 0, {GEMINI_GLOBAL_DAILY_LIMIT:'12'})[0].max,12)
})

test('quota commits all counters or rolls back when a limit is reached', async () => {
  for (const reject of [false,true]) {
    const events=[]
    let count=0
    const pool={connect:async()=>({query:async(sql)=>{events.push(sql.split(/\s/)[0]); if(sql.startsWith('INSERT')) return {rows:reject && ++count===3 ? [] : [{usos:1}]}; return {rows:[]}},release:()=>events.push('release')})}
    const run=reserveAssistantQuota(pool,1,'en',0,{})
    if(reject) await assert.rejects(run,/message limit/)
    else await run
    assert.equal(events.at(-2),reject?'ROLLBACK':'COMMIT')
    assert.equal(events.at(-1),'release')
  }
})

test('history is bounded without starting with a model response', () => {
  const old=Array.from({length:40},(_,i)=>({role:i%2?'model':'user',content:'x'.repeat(1000)}))
  const messages=boundedHistory(old,'hello',3500)
  assert.equal(messages[0].role,'user')
  assert.equal(messages.at(-1).content,'hello')
  assert.ok(messages.reduce((n,x)=>n+x.content.length,0)<=3500)
  assert.ok(messages.length<=13)
})

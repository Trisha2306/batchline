import express from 'express'
import { apply, RuleError } from '../shared/ledger.js'

export function createApp(store) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', express.json({ limit: '12kb' }))

  app.get('/api/ledger', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store').json(await store.read())
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/ledger', async (req, res, next) => {
    try {
      if (!req.is('application/json')) throw new RuleError('Use application/json.', 415)
      const current = await store.read()
      const updated = apply(current, req.body)
      if (!await store.replace(current.revision, updated)) {
        throw new RuleError('Another change was saved first. Reload before saving.', 409)
      }
      res.json(updated)
    } catch (error) {
      next(error)
    }
  })
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown endpoint.' }))
  app.use(express.static('dist'))
  app.use((error, req, res, next) => {
    if (error instanceof RuleError) return res.status(error.status).json({ error: error.message })
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' })
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' })
    console.error(error.name)
    res.status(503).json({ error: 'Storage unavailable. Reload to check the last saved change.' })
  })
  return app
}

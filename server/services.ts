import express from 'express'
import { unavailable } from '../shared/contracts/error.ts'
import {
  billPhotoPath,
  photoReadRequest,
  photoReadResponse,
} from '../shared/contracts/bill.ts'
import {
  addressPath,
  addressRequest,
  addressResult,
} from '../shared/contracts/home.ts'
import {
  production,
  productionPath,
  productionRequest,
} from '../shared/contracts/production.ts'
import { roofPath, roofRequest, roofResult } from '../shared/contracts/roof.ts'
import { visitorOf } from './account.ts'
import { AppError } from './errors.ts'
import { google, photoReader, pvwatts } from './providers.ts'
import { inSceArea } from './serviceArea.ts'
import { limits } from './store.ts'

/** Endpoints that call a provider. Each uses one of the visitor's tries. */
export const services = express.Router()

services.post(
  billPhotoPath,
  // Ten images of 2 MB each, as base64.
  express.json({ limit: '27mb' }),
  async (req, res) => {
    const input = photoReadRequest.safeParse(req.body)
    if (!input.success) throw new AppError('invalid_request')
    if (!photoReader.available)
      throw new AppError('service_unavailable', { message: unavailable.photo })
    await limits.spend('photo', await visitorOf(req, res))
    res.json(photoReadResponse.parse(await photoReader.read(input.data.images)))
  },
)

services.use([addressPath, roofPath], express.json({ limit: '4kb' }))

services.post(addressPath, async (req, res) => {
  const input = addressRequest.safeParse(req.body)
  if (!input.success) throw new AppError('invalid_request')
  if (!google.available)
    throw new AppError('service_unavailable', { message: unavailable.address })
  await limits.spend('address', await visitorOf(req, res))
  const home = await google.locate(input.data.address)
  res.json(addressResult.parse({ ...home, inSceArea: inSceArea(home.center) }))
})

services.post(roofPath, async (req, res) => {
  const input = roofRequest.safeParse(req.body)
  if (!input.success) throw new AppError('invalid_request')
  if (!google.available)
    throw new AppError('service_unavailable', { message: unavailable.roof })
  await limits.spend('roof', await visitorOf(req, res))
  res.json(roofResult.parse(await google.findPanels(input.data.center)))
})

services.post(
  productionPath,
  express.json({ limit: '4kb' }),
  async (req, res) => {
    const input = productionRequest.safeParse(req.body)
    if (!input.success) throw new AppError('invalid_request')
    await limits.spend('production', await visitorOf(req, res))
    res.json(production.parse(await pvwatts.estimate(input.data)))
  },
)

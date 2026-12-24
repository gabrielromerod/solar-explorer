import express from 'express'
import {
  AppError,
  parseRequest,
  unavailable,
} from '../shared/contracts/error.ts'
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
import { google, photoReader, pvwatts } from './providers.ts'
import { inSceArea } from './serviceArea.ts'
import { limits } from './store.ts'
import { production as isProduction } from './settings.ts'

/** Endpoints that call a provider. Each uses one of the visitor's tries. */
export const services = express.Router()

services.post(
  billPhotoPath,
  // Refuse paid image processing before allocating a large JSON body.
  (_req, _res, next) => {
    if (isProduction)
      throw new AppError('service_unavailable', { message: unavailable.photo })
    next()
  },
  // Ten images of 2 MB each, as base64.
  express.json({ limit: '27mb' }),
  async (req, res) => {
    const input = parseRequest(photoReadRequest, req.body)
    if (!photoReader.available)
      throw new AppError('service_unavailable', { message: unavailable.photo })
    await limits.spend('photo', await visitorOf(req, res))
    res.json(photoReadResponse.parse(await photoReader.read(input.images)))
  },
)

services.use([addressPath, roofPath], express.json({ limit: '4kb' }))

services.post(addressPath, async (req, res) => {
  const input = parseRequest(addressRequest, req.body)
  if (!google.available)
    throw new AppError('service_unavailable', { message: unavailable.address })
  await limits.spend('address', await visitorOf(req, res))
  const home = await google.locate(input.address)
  res.json(addressResult.parse({ ...home, inSceArea: inSceArea(home.center) }))
})

services.post(roofPath, async (req, res) => {
  const input = parseRequest(roofRequest, req.body)
  if (!google.available)
    throw new AppError('service_unavailable', { message: unavailable.roof })
  await limits.spend('roof', await visitorOf(req, res))
  res.json(roofResult.parse(await google.findPanels(input.center)))
})

services.post(
  productionPath,
  express.json({ limit: '4kb' }),
  async (req, res) => {
    const input = parseRequest(productionRequest, req.body)
    await limits.spend('production', await visitorOf(req, res))
    res.json(production.parse(await pvwatts.estimate(input)))
  },
)

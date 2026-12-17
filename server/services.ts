import express from 'express'
import { unavailable } from '../shared/contracts/error.ts'
import {
  billPhotoPath,
  photoReadRequest,
  photoReadResponse,
} from '../shared/contracts/reading.ts'
import { visitorOf } from './account.ts'
import { AppError } from './errors.ts'
import { photoReader } from './providers.ts'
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

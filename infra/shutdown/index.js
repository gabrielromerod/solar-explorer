import { cloudEvent } from '@google-cloud/functions-framework'
import { handle } from './handler.js'

cloudEvent('stopBilling', (event) => handle(event, process.env, fetch))

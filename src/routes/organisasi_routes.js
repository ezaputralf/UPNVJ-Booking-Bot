import { Router } from 'express'
import { createOrganisasi, getAllOrganisasi, getOrganisasiById, updateOrganisasi, deleteOrganisasi } from '../controllers/organisasi_controller.js'

const router = Router()

router.post('/', createOrganisasi)         // POST /organisasi
router.get('/', getAllOrganisasi)            // GET /organisasi
router.get('/:id', getOrganisasiById)        // GET /organisasi/:id
router.put('/:id', updateOrganisasi)         // PUT /organisasi/:id
router.delete('/:id', deleteOrganisasi)      // DELETE /organisasi/:id

export default router;
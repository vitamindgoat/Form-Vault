# Form Vault

Deploy this folder as a Vercel project. If you import the whole workspace repository, select Form-Vault-Vercel as its Root Directory. Use the Vite preset, npm run build and dist as the output directory.

1. In the Vercel project's Storage tab create a **public Vercel Blob store** and connect it to the project. This provides BLOB_READ_WRITE_TOKEN.
2. Add GALLERY_PASSWORD in the project's Environment Variables. Use a long unique password and keep it private.
3. Deploy or redeploy. Open Upload pair and enter the owner password to publish a reference image, GLB model and optional preview image. Files in the gallery are public.

The included Fractured Hollow Mask opens immediately. Drag the model to rotate and scroll or pinch to zoom. The image formats are PNG, JPEG and WebP (up to 20 MiB each). Models must be self-contained GLB files up to 200 MiB.

For local gallery preview use npm install and npm run dev. For uploads use Vercel dev with the connected project's environment. A failed upload can leave unlisted files in Blob storage.

Choose **Manage** and enter the owner password to rename pairs, swap the reference and preview, or delete a pair. Choose **Free board** and drag a pair by its Move handle to place it anywhere on the board. The arrow keys also move a focused handle. Visitors can switch between the list and your saved board. Lock gallery ends management mode.

Deleting an uploaded pair removes its gallery record and unshared uploaded files. Deleting the bundled sample hides it from the gallery. In the viewer, drag to orbit, right-drag or use two fingers to pan, and choose Reset view to return to the starting angle.

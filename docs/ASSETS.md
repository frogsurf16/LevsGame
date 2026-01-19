# Assets

## Present
- `src/3dmodels/scorpion.glb`
- `src/3dmodels/crab_mountain.glb` (currently unused)
- `assets/fox.jpg`

## Expected But Missing
- `/models/fox.glb`
- `/models/panda.glb`

## Notes
- Renderer has fallback geometry for fox and panda if GLB files are missing.
- Consider moving expected assets under `assets/` or `public/` and updating loader paths.

"""Makes a film (H.264 .mp4, no sound) from a folder of numbered pictures, with Blender's own
encoder (so no other program is needed).

    Blender -b --factory-startup -P art/film.py -- <folder of 0000.png ...> <out.mp4> [frames a second]

art/render.sh runs it for the Nativity's living loop: art/build/alive-film/<state>/ ->
assets/countdown-alive[-<state>].mp4.
"""
import os
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
folder, out = os.path.abspath(argv[0]), os.path.abspath(argv[1])
fps = int(argv[2]) if len(argv) > 2 else 20
files = sorted(f for f in os.listdir(folder) if f.endswith(".png"))

scene = bpy.context.scene
scene.sequence_editor_create()
strips = scene.sequence_editor.strips if hasattr(scene.sequence_editor, "strips") else scene.sequence_editor.sequences
strip = strips.new_image("frames", os.path.join(folder, files[0]), 1, 1)
for f in files[1:]:
    strip.elements.append(f)
strip.frame_final_duration = len(files)
first = bpy.data.images.load(os.path.join(folder, files[0]))
scene.render.resolution_x, scene.render.resolution_y = first.size
scene.render.resolution_percentage = 100
scene.render.fps = fps
scene.frame_start, scene.frame_end = 1, len(files)
# The pictures are finished: no second colour treatment on the way into the film.
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.render.use_sequencer = True
settings = scene.render.image_settings
if hasattr(settings, "media_type"):
    settings.media_type = "VIDEO"
settings.file_format = "FFMPEG"
ff = scene.render.ffmpeg
ff.format = "MPEG4"
ff.codec = "H264"
ff.constant_rate_factor = os.environ.get("ART_FILM_QUALITY", "HIGH")
ff.ffmpeg_preset = "GOOD"
ff.gopsize = fps
ff.audio_codec = "NONE"
scene.render.filepath = out
bpy.ops.render.render(animation=True)
print(f"[art] film {out}: {len(files)} frames at {fps}/s, {os.path.getsize(out) // 1024} KB")

-- Run after creating or renaming the table to project_walkthroughs.
-- Match installation titles only. Renamed or deleted starters can be added again.
BEGIN;
LOCK TABLE project_walkthroughs IN SHARE ROW EXCLUSIVE MODE;

WITH starters(name, objective, hints) AS (
  VALUES
  ('Getting Started',
    'Find Surface Modes, panels and tools.',
    '[
      [
        "Design Mode",
        "Switch from the cube to the crossed tools. Look for the grid below the Scene."
      ],
      [
        "Assets",
        "Open Assets in 3D or return to Design. Find Project Assets and expand Design Properties below it."
      ],
      [
        "Tools",
        "Close Project Tour with X. Choose Tools, then Project Tour to return to this step."
      ]
    ]'),
  ('Home Design',
    'Build a room with a Door and Window.',
    '[
      [
        "Design Mode",
        "Choose the crossed tools in the top bar. The drawing grid opens below the Scene."
      ],
      [
        "Project Measurement Units",
        "In Design settings, choose Metric. On a phone, scroll below the canvases."
      ],
      [
        "Wall",
        "Leave Connect Wall Endpoints on. Tap four corners of a 4 m by 3 m room, then the first corner again. Choose Select to stop."
      ],
      [
        "Dimensions",
        "Turn on the ruler. Look for a 4 m width and a 3 m depth."
      ],
      [
        "Select",
        "Pick a Wall under Project Assets, then Architecture. Set Corner X values 400 cm apart and Corner Z values 300 cm apart."
      ],
      [
        "Floor",
        "Keep Connect Floor Corners on. Tap each corner, then the first again to fill the rectangle."
      ],
      [
        "3D View",
        "Check for one continuous surface inside the Walls."
      ],
      [
        "Door",
        "Tap the middle of a short Wall. Keep the opposite Wall clear."
      ],
      [
        "Window",
        "Tap a long Wall away from a corner. Check the opening above the sill."
      ]
    ]'),
  ('Connected Rooms',
    'Extend a first room with a shared Wall and Door.',
    '[
      [
        "Wall",
        "From one end of the clear short Wall, draw 2 m outward, 3 m parallel to it, then back to its other end."
      ],
      [
        "Select",
        "Stop at the opposite endpoint. Count seven Walls under Architecture."
      ],
      [
        "Floor",
        "Trace only the new room. Check for separate Floors of 12 and 6 square metres."
      ],
      [
        "Door",
        "Tap the shared Wall. Look for one passage between the rooms."
      ],
      [
        "Save Project",
        "Choose the disk icon and wait for confirmation. Reopen the same Project number from Dashboard. Check for seven Walls, two Floors, two Doors and one Window."
      ]
    ]'),
  ('3D Scene',
    'Choose ground, add a Model and Character, then review.',
    '[
      [
        "Tools",
        "Open Project Tour, choose the built-in 3D Scene and select ground or Terrain."
      ],
      [
        "Add",
        "In 3D, choose a Model and place it on the ground."
      ],
      [
        "Add",
        "Place a Character beside the Model with space to move."
      ],
      [
        "3D View",
        "Check that the Character and Model both appear on the ground."
      ],
      [
        "Save Project",
        "Save and check the confirmation."
      ]
    ]'),
  ('Interior Design',
    'Furnish a room and adjust finishes and lighting.',
    '[
      [
        "Add",
        "In 3D choose a Model. Choose furniture and place it inside the Floor. Check that the Door swings clear."
      ],
      [
        "Select",
        "In Design, pick a Wall or Floor. Under Appearance change the object color or texture and inspect it in 3D."
      ],
      [
        "Scene",
        "In 3D, open Scene and find Architectural lighting. Adjust the fill and compare shadow detail on the furniture."
      ]
    ]'),
  ('Landscape Design',
    'Choose terrain, trace a path and add planting.',
    '[
      [
        "Tools",
        "Use Project Tour, then 3D Scene. Choose terrain for the site. Check where the entrance meets the ground in 3D."
      ],
      [
        "Patio / Driveway",
        "In Design, trace a narrow strip from the entrance and tap the first corner again. Check the paved surface."
      ],
      [
        "Add",
        "In 3D choose a Model. Place a plant Model beside the paving. Inspect the path in 3D and keep it clear."
      ]
    ]'),
  ('Materials & Estimates',
    'Measure surfaces, assign products and review costs.',
    '[
      [
        "Assets",
        "In Design, expand Material Quantities. Compare a Floor area with its length times width."
      ],
      [
        "Estimates",
        "Open Materials & Estimates. Select the measured surface and assign a material with a purchase unit and coverage."
      ],
      [
        "Estimates",
        "Enter a positive price per purchase unit. Compare the quantity including waste times price with the material subtotal."
      ]
    ]'),
  ('Project Versions',
    'Save, duplicate, compare and recover private alternatives.',
    '[
      [
        "Save Project",
        "Note the original Project number. Save your work and wait for confirmation before creating another version."
      ],
      [
        "Save As",
        "Save this step first. Choose Save As: New Version and give the copy a distinct name. Verify its number and privacy, then return to the original."
      ],
      [
        "Dashboard",
        "Save first. Open each Project number from Dashboard in separate tabs. Compare the same view and note a difference or verify identical contents."
      ],
      [
        "Dashboard",
        "Save first. In your original Project history, inspect a saved version. Recover it as a separate private Project. Check both numbers and return to the unchanged original."
      ]
    ]')
)
INSERT INTO project_walkthroughs (name, objective, hints)
SELECT s.name, s.objective, s.hints::jsonb
FROM starters AS s
WHERE NOT EXISTS (
  SELECT 1 FROM project_walkthroughs AS existing
  WHERE existing.user_id IS NULL
    AND existing.project_id IS NULL
    AND lower(trim(existing.name)) = lower(trim(s.name))
)
RETURNING id, name, revision;

COMMIT;

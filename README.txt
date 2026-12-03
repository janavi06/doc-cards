DOCTOR DIRECTORY

Open index.html in a browser. The 30 doctor records supplied in the workbook are bundled locally in doctors-data.js and appear in both Cards and List views.

Directory features
- Search by doctor name, specialty, city, state, hospital or branch.
- Filter by experience and hospital.
- Sort by experience. Rating and fee sorting remain unavailable because those values were not included in the workbook.
- Switch between Cards and List layouts. Both layouts present each doctor in the same profile arrangement: doctor summary, education table, clinical expertise, practice locations, and source details. Pagination keeps the rendered page bounded for larger directories.
- View Profile opens the record details. Book Appointment uses the listed phone number when available.

Data notes
The source workbook includes doctor names, designations, departments, qualifications, experience, hospital and branch details, locations, source information, registration IDs, last checked date and appointment contacts. It does not supply doctor photos, verification flags, ratings, review counts, consultation fees or availability. Those fields are shown as unavailable and are not invented. Profile page URLs in the workbook are truncated, so View Profile opens the local details rather than linking to an unreliable URL.

The configured capacity is 100,000 records, but this package currently contains only the 30 records in the supplied workbook. Add further records to doctors-data.js using the existing object structure.


Latest layout refinement
- Doctor portrait appears above the doctor's name, with experience directly below.
- Education displays qualification, institution and year as separate aligned fields.
- Missing institution/year values are labelled 'Not listed'; no real doctor credentials or graduation years have been invented.
- Each branch/location row has its own profile link when the source data provides a usable URL; otherwise it opens the local doctor details.
- Department, designation, branch and profile actions are aligned by practice row.

Latest refinements
- Each list-column filter menu includes its own search field.
- Shortlist rows remain heart-only; the column header reads Shortlist.
- City column is narrower and Exp column is wider.
- S. NO. header is compact and stays on one line.
- Filter focus and dropdown accents use the directory green.


Latest requested refinements
- List-view column headings are uppercase.
- The experience heading reads EXP with (IN YRS) directly underneath.
- Every filter in both Cards and List view includes an option-search field inside the filter.
- Filter surfaces are white/neutral with green focus and selection accents; blue styling has been removed from the filter panels.


Additional filter refinement
- All existing doctor records remain bundled in doctors-data.js; the dataset was retained unchanged.
- Card-view filters now open a dropdown popover. Each popover has its own search field at the top, followed by searchable options.
- List-view column filter popovers keep their search field at the top.
- The EXP heading and (IN YRS) subheading use matching font size, weight and color.
- Blue hover/focus states have been removed from filter options; hover and selection use the directory's soft green treatment.


Latest List-view fixes
- Opened filter dropdowns in List view now stack above the green table header and doctor rows instead of being hidden behind them.
- Experience values in List-view rows display only the number (for example, 25 or 22+); the separate EXP (IN YRS) heading remains unchanged.


Dropdown overlap repair
- The underlying native select is now fully hidden after its searchable custom dropdown is created, preventing duplicate dropdown controls.
- The currently opened filter is raised above adjacent filter labels and the doctor table.
- Closing or switching filters resets the open-filter stacking state.

Experience heading refinement: (IN YRS) is explicitly placed on the line directly below EXP in the List-view column heading.

Experience heading final adjustment: EXP and (IN YRS) appear beside each other on one line, with matching font styling.


Latest requested changes
- Added a checkbox indicator at the left of each option in Card and List filter dropdowns. The checked box indicates the currently selected filter option.
- Removed the City column from List view; the remaining columns and doctor records are retained.


Latest layout adjustment
- The filter panel now appears above the search field and Cards/List view toggle.
- The search field and Cards/List toggle are positioned together below the filters.
- Existing doctor data, filter behavior, cards, list layout and other features are retained.


Select-all filter refinement
- Added a Select All checkbox at the top of every filter dropdown in both Cards and List views.
- Select All checks every option for that filter; unchecking it clears that filter's selected options.
- Individual options remain multi-selectable, and the dropdown stays open while selections are changed.

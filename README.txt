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

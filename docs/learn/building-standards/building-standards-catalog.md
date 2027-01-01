# Build a reference from Authority to Edition

**Super Admin walkthrough.** Start with the official document open. Your goal is to create a reference another reviewer can trace to a specific publication.

## Find the existing records first

1. Open **Admin → Building Standards → Setup**. Check the directory match for the organization. A saved website match establishes only that the directory fields agree.
2. In **Authorities**, locate the issuer and note its ID. In **Standards**, search for the title. If the same work already exists, reuse it.
3. If a Standard is missing, choose **Add** in Standards. Enter its title, stable key and kind. Select the issuing Authority and save. A Standard groups Editions of that work.

## Create a draft Edition

![Create Editions dialog with the Standard lookup, revision, official URL, rights and publication date](../../../public/learn/screenshots/building-standards-editions.png)

*Empty Edition editor, captured from the App component in isolation.*

1. Open [Editions](/admin/building-standards/editions) and choose **Add**.
2. Enter the Edition label. Search for the parent Standard or enter its ThreeD ID. Check the match before continuing.
3. Enter the revision and official HTTPS document URL. Record the publication date only when verified. Resolve rights before review. Use **Link only** when the catalog should retain a citation without copied text.
4. Choose **Save**, then **View** to inspect the draft. Choose **Review** only after checking scope, source and usage rights. **Publish** locks the reviewed revision.

## Choose the right dependent record

- **Provisions** identify a section of an Edition. Use an exact locator and heading. Leave summaries empty for link-only Editions.
- **Jurisdictions** identify geographic areas. **Adoptions** connect an Edition to the jurisdiction, adopting authority and legal instrument. Verify dates separately.
- **Regulatory History** connects two Editions when one changes the other.

For an eligible GovInfo import, search the catalog before manually creating anything. The import already creates a Standard and draft Edition.

[Where do standards originate?](building-standards-origins.md)

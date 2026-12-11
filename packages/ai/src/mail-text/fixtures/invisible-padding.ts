// A promotional mail in HTML only, whose hidden preheader is padded, as mailing tools do, with
// invisible characters and spaces, so that no text of the body shows in the preview of a list.
export const paddedPreheaderHtml = `<html><body>
<div style="display:none;max-height:0;overflow:hidden">Jusqu'à -40 % sur les vols d'hiver${'&#847; &zwnj; &nbsp; &#8199; &shy; '.repeat(60)}</div>
<p>Bonjour Alex,</p>
<p>Nos vols d'hiver sont en promotion jusqu'à dimanche.</p>
</body></html>`;

/* @web/test-runner snapshot v1 */
export const snapshots = {};

snapshots["Link previews tests trigger mouseenter event to show tooltip"] = 
`<div
  class="readthedocs-linkpreview"
  data-linkpreview-href="http://localhost:8000/link.html"
>
  <div class="readthedocs-linkpreview-content">
    <section>
      <h1>
        Title
      </h1>
      <p>
        Paragraph
      </p>
    </section>
  </div>
  <div class="readthedocs-linkpreview-arrow">
  </div>
</div>
`;
/* end snapshot Link previews tests trigger mouseenter event to show tooltip */

snapshots["Link previews tests trigger mouseenter event without response to show Loading... tooltip"] = 
`<div
  class="readthedocs-linkpreview"
  data-linkpreview-href="http://localhost:8000/link.html"
  style="--readthedocs-linkpreview-background: #fff;"
>
  <div class="readthedocs-linkpreview-content">
    Loading...
  </div>
  <div class="readthedocs-linkpreview-arrow">
  </div>
</div>
`;
/* end snapshot Link previews tests trigger mouseenter event without response to show Loading... tooltip */


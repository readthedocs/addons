🦸 Read the Docs Addons
=======================

JavaScript client injected into documentation pages served at Read the Docs.
This client allows projects to quickly integrate with all the nice features that Read the Docs offers.


Examples
--------

We maintain a list of examples to check our JavaScript client is working correctly:

.. raw:: html

   <div id="local-slider">
   <label class="switch">
     <input type="checkbox">
     <span class="slider round"></span>
   </label>
   <span><small>Make links to point to development instance</small></span>
   </div>

   <script type="text/javascript">
     const checkbox = document.querySelector("#local-slider input");
     checkbox.checked = false;

     checkbox.addEventListener("change", function (event) {
       for (const link of document.querySelectorAll("a")) {
         if (event.currentTarget.checked) {
           if (link.href.startsWith("https://test-builds.readthedocs.io/")) {
             link.href = link.href.replace("https://test-builds.readthedocs.io/", "http://test-builds.devthedocs.org/");
           }
         }
         else {
           if (link.href.startsWith("http://test-builds.devthedocs.org/")) {
             link.href = link.href.replace("http://test-builds.devthedocs.org/", "https://test-builds.readthedocs.io/");
           }
         }
       }
     });
   </script>

* `Antora <https://test-builds.readthedocs.io/en/antora/>`_
* `Asciidoctor <https://test-builds.readthedocs.io/en/asciidoctor/>`_
* `D2L-Book <https://test-builds.readthedocs.io/en/d2lbook/>`_
* `Docsify <https://test-builds.readthedocs.io/en/docsify/>`_
* `Docusaurus <https://test-builds.readthedocs.io/en/docusaurus/>`_
* `Jekyll <https://test-builds.readthedocs.io/en/jekyll/>`_
* `Jupyter Book <https://test-builds.readthedocs.io/en/jupyter-book/>`_
* `mdBook <https://test-builds.readthedocs.io/en/mdbook/>`_
* `MkDocs <https://test-builds.readthedocs.io/en/mkdocs/>`_
* `MkDocs (Material theme) <https://test-builds.readthedocs.io/en/mkdocs-material/>`_
* `MkDocs (Terminal theme) <https://test-builds.readthedocs.io/en/mkdocs-terminal/>`_
* `Pelican <https://test-builds.readthedocs.io/en/pelican/>`_
* `Piccolo <https://test-builds.readthedocs.io/en/piccolo/>`_
* `Sphinx (Alabaster theme) <https://test-builds.readthedocs.io/en/alabaster-theme/>`_
* `Sphinx (Awesome theme) <https://test-builds.readthedocs.io/en/sphinx-awesome/>`_
* `Sphinx (Furo theme) <https://test-builds.readthedocs.io/en/furo/>`_
* `Sphinx (Immaterial theme) <https://test-builds.readthedocs.io/en/immaterial-theme/>`_
* `Sphinx (PyData theme) <https://test-builds.readthedocs.io/en/pydata-theme/>`_
* `Sphinx (Read the Docs theme) <https://test-builds.readthedocs.io/en/latest/>`_
* `Sphinx (Shibuya theme) <https://test-builds.readthedocs.io/en/shibuya-theme/>`_
* `Starlight <https://test-builds.readthedocs.io/en/starlight/>`_
* `VitePress <https://test-builds.readthedocs.io/en/vitepress/>`_
* `Zensical <https://test-builds.readthedocs.io/en/zensical/>`_


Flyout v2 preview
-----------------

A redesigned flyout that hosts the other addons in a single bar is shipped
as a separate preview bundle while it is being developed (see `#574
<https://github.com/readthedocs/addons/issues/574>`_). Append
``?readthedocs-flyout-v2=true`` to any page to try it: the regular addons then
load ``readthedocs-addons-v2.js`` instead of running themselves. The choice is
remembered in a cookie while you browse that site;
``?readthedocs-flyout-v2=false``, or the × under *Settings* in the bar,
switches back. Readers who never opt in only ever run the regular addons.

Contents
--------

.. toctree::

   testing

.. raw:: html

    <style>
    /* The switch - the box around the slider */
    /* https://www.w3schools.com/howto/howto_css_switch.asp */
    .switch {
      position: relative;
      display: inline-block;
      width: 30px;
      height: 17px;
    }

    /* Hide default HTML checkbox */
    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }

    /* The slider */
    .slider {
      position: absolute;
      cursor: pointer;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: #ccc;
      -webkit-transition: .4s;
      transition: .4s;
    }

    .slider:before {
      position: absolute;
      content: "";
      height: 13px;
      width: 13px;
      left: 2px;
      bottom: 2px;
      background-color: white;
      -webkit-transition: .4s;
      transition: .4s;
    }

    input:checked + .slider {
      background-color: #2196F3;
    }

    input:focus + .slider {
      box-shadow: 0 0 1px #2196F3;
    }

    input:checked + .slider:before {
      -webkit-transform: translateX(13px);
      -ms-transform: translateX(13px);
      transform: translateX(13px);
    }

    /* Rounded sliders */
    .slider.round {
      border-radius: 17px;
    }

    .slider.round:before {
      border-radius: 50%;
    }
    </style>

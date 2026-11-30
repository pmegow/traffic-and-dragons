// Designer file operations share one disclosure; image choices come from the game's registry.
function focusDesignerFile(){document.getElementById("designer-file-toggle").focus();}
function showDesignerRenderOptions(){
  renderModel=resolveRenderModel(store.get(RENDER_MDL_K)||renderModel);
  var options=RENDER_MODELS.map(function(model){return "<option value='"+esc(model.id)+"'"+(model.id===renderModel?" selected":"")+">"+esc(model.label)+"</option>";}).join("");
  modalShell("designer-render-modal",
    "<div class='designer-render-heading'><h2>Render Options</h2><button class='tbtn' id='designer-render-close'>Close</button></div>"
    +"<label for='designer-render-model'>Image model</label><select id='designer-render-model'>"+options+"</select>"
    +"<p>Used for Designer portraits and shared with the game's Render Options. Reload an already-open game to use a changed choice.</p>"
    +"<p>Text generation uses the separate Text model setting in File.</p>"
    +"<p id='designer-render-status' role='status' aria-live='polite'></p>",
    {maxWidth:440,closeId:"designer-render-close",outside:true});
  document.getElementById("designer-render-model").addEventListener("change",function(){
    renderModel=resolveRenderModel(this.value);
    var status=document.getElementById("designer-render-status");
    try{store.set(RENDER_MDL_K,renderModel);if(localStorage.getItem(RENDER_MDL_K)!==renderModel)throw new Error("Browser storage did not retain the image model setting.");status.className="";status.textContent="Image model saved.";}
    catch(e){console.warn("[designer render options] "+e.message);status.className="err";status.textContent="Model selected for this tab, but the setting could not be saved: "+e.message;}
  });
}
/* DARK MODE (owner 2026-11-30). The page already follows the game's choice (website/game-theme.js reads the game's key
   and sets data-theme before first paint); this is the switch for it on this page. It writes the SAME key, so the game
   and every other page follow. A choice that cannot be saved still holds for this tab, and that is said. */
var DESIGNER_THEME_KEY="tnd_theme_v1";
function designerTheme(){return document.documentElement.getAttribute("data-theme")==="light"?"light":"dark";}
function paintDesignerTheme(){var b=document.getElementById("btn-dark-mode");if(b){b.textContent="Dark mode: "+(designerTheme()==="dark"?"on":"off");b.setAttribute("aria-pressed",designerTheme()==="dark"?"true":"false");}}
function toggleDesignerTheme(){
  var next=designerTheme()==="dark"?"light":"dark";
  try{localStorage.setItem(DESIGNER_THEME_KEY,next);if(localStorage.getItem(DESIGNER_THEME_KEY)!==next)throw new Error("browser storage did not keep the setting");}
  catch(e){console.warn("[designer dark mode] "+e.message);if(typeof setStatus==="function")setStatus("Dark mode is "+(next==="dark"?"on":"off")+" for this tab, but the choice could not be saved: "+e.message,"warn");}
  document.documentElement.setAttribute("data-theme",next);
  document.dispatchEvent(new Event("tnd:theme"));
}
function buildDesignerFileMenu(){
  var groups=[
    [{id:"btn-new",label:"New blueprint"},{id:"btn-load",label:"Load from local disk"},{id:"btn-save",label:"Save .blueprint"}],
    [{id:"btn-library",label:"Load from Library / Catalog"},{id:"btn-publish",label:"Save to My Library"},{id:"btn-publish-catalog",label:"Publish to Catalog",hidden:true}],
    [{id:"btn-dark-mode",label:"Dark mode"}],
    [{id:"btn-render-options",label:"Render Options…"},{id:"btn-render-missing",label:"Render all missing portraits"},{id:"btn-fit-text",label:"Shorten long text",hidden:true},{id:"btn-original-text",label:"Download original text",hidden:true}]
  ];
  var menu=document.getElementById("designer-file"),panel=document.getElementById("designer-file-panel");
  panel.innerHTML=groups.map(function(group){return "<div class='designer-file-group'>"+group.map(function(item){return "<button type='button' id='"+item.id+"'"+(item.hidden?" hidden":"")+">"+item.label+"</button>";}).join("")+"</div>";}).join("")
    +"<div class='designer-file-model'><label for='llm-sel'>Text model</label><select id='llm-sel' title='Model used by Generate, AI assistant and Review'></select></div>";
  menu.addEventListener("click",function(event){
    var button=event.target.closest("button");
    if(button&&panel.contains(button)){menu.open=false;focusDesignerFile();}
  },true); // Close before an action opens a modal, so its focus returns to the visible summary.
  document.addEventListener("click",function(event){if(!menu.contains(event.target))menu.open=false;});
  document.addEventListener("keydown",function(event){if(event.key==="Escape"&&menu.open){event.preventDefault();menu.open=false;focusDesignerFile();}});
  menu.addEventListener("focusout",function(event){if(event.relatedTarget&&!menu.contains(event.relatedTarget))menu.open=false;});
  document.getElementById("btn-render-options").addEventListener("click",showDesignerRenderOptions);
  document.getElementById("btn-render-missing").addEventListener("click",renderMissingDesignerPortraits);
  document.getElementById("btn-dark-mode").addEventListener("click",toggleDesignerTheme);
  document.addEventListener("tnd:theme",paintDesignerTheme);paintDesignerTheme();
}
buildDesignerFileMenu();

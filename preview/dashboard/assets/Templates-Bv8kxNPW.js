const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/CodeEditorImpl-CLQLEZHd.js","assets/index-BvvH8HOs.js","assets/index-ZS7_10Cn.css"])))=>i.map(i=>d[i]);
import{B as L,f as P,o as c,c as y,r as $,m as v,R as ct,g as bt,aE as q,aF as Tt,z as D,aG as wt,aH as I,v as _t,aI as nt,l as pt,w as K,n as m,q as M,a as B,e as f,ae as ft,h as xt,a3 as E,y as p,p as J,F as R,a8 as Bt,d as Z,M as n,A as d,al as Lt,aJ as Pt,ao as Ct,aK as At,aC as Vt,N as S,ak as It,E as Et,G as U,an as St,I as G,b as N,aq as Nt,t as st}from"./index-BvvH8HOs.js";import{d as Ot,s as zt,b as Dt,u as it,_ as Kt,a as Mt,c as Rt}from"./ErrorState.vue_vue_type_script_setup_true_lang-DmOtHILc.js";import{u as Ht,a as Ft,_ as qt,G as Ut}from"./useDeleteConfirm-CwTlSuam.js";import{s as Gt}from"./index-B7vv4Akt.js";import{s as Wt}from"./index-DW6Ktso3.js";import{a as jt}from"./index-DGdt0_1x.js";import{u as Qt,G as rt}from"./useMediaQuery-D-CvGbsf.js";import{G as Jt}from"./PhPencilSimple.vue-DizaoFBN.js";import{I as Zt}from"./PhPlus.vue-BskIM1iJ.js";import{_ as Xt}from"./AppDialog.vue_vue_type_script_setup_true_lang--qNB3IEV.js";import{s as Yt,G as te,H as ee,a as ae}from"./index-nZLs4tg1.js";import{_ as ne}from"./EmptyState.vue_vue_type_script_setup_true_lang-BfjFViW2.js";import{_ as O}from"./FormField.vue_vue_type_script_setup_true_lang-BBxwVA0x.js";import{_ as ot}from"./AppInput.vue_vue_type_script_setup_true_lang-SnXWv0Bc.js";import{_ as se}from"./SwitchField.vue_vue_type_script_setup_true_lang-Cz8c62_w.js";import{_ as ie}from"./StatusTag.vue_vue_type_script_setup_true_lang-B83-iuO9.js";import{_ as lt}from"./IconButton.vue_vue_type_script_setup_true_lang-Q2v3lt5S.js";import{u as re}from"./useApiToast-DiIjHfxj.js";import{u as oe}from"./useClientList-CcUx0PPa.js";import{u as le}from"./schemas-Doz3V3sG.js";import{u as de}from"./useRowPending-Byh-r7df.js";import{f as ue}from"./format-ByXXRg3W.js";import{t as z,b as ce}from"./lp-B-OqSw7e.js";import{b as dt,t as be}from"./library.schema-B3MXKZs8.js";import"./index-xlbEx3TG.js";import"./PhMagnifyingGlass.vue-DQeScjBl.js";import"./PhX.vue-Dm3V4qUp.js";import"./useUnsavedChanges-BR7ePQe-.js";import"./index-Cw2od9Lk.js";import"./index-D6k8QnBU.js";var pe=`
    .p-tabs {
        display: flex;
        flex-direction: column;
    }

    .p-tablist {
        display: flex;
        position: relative;
        overflow: hidden;
        background: dt('tabs.tablist.background');
    }

    .p-tablist-viewport {
        overflow-x: auto;
        overflow-y: hidden;
        scroll-behavior: smooth;
        scrollbar-width: none;
        overscroll-behavior: contain auto;
    }

    .p-tablist-viewport::-webkit-scrollbar {
        display: none;
    }

    .p-tablist-tab-list {
        position: relative;
        display: flex;
        border-style: solid;
        border-color: dt('tabs.tablist.border.color');
        border-width: dt('tabs.tablist.border.width');
    }

    .p-tablist-content {
        flex-grow: 1;
    }

    .p-tablist-nav-button {
        all: unset;
        position: absolute !important;
        flex-shrink: 0;
        inset-block-start: 0;
        z-index: 2;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: dt('tabs.nav.button.background');
        color: dt('tabs.nav.button.color');
        width: dt('tabs.nav.button.width');
        transition:
            color dt('tabs.transition.duration'),
            outline-color dt('tabs.transition.duration'),
            box-shadow dt('tabs.transition.duration');
        box-shadow: dt('tabs.nav.button.shadow');
        outline-color: transparent;
        cursor: pointer;
    }

    .p-tablist-nav-button:focus-visible {
        z-index: 1;
        box-shadow: dt('tabs.nav.button.focus.ring.shadow');
        outline: dt('tabs.nav.button.focus.ring.width') dt('tabs.nav.button.focus.ring.style') dt('tabs.nav.button.focus.ring.color');
        outline-offset: dt('tabs.nav.button.focus.ring.offset');
    }

    .p-tablist-nav-button:hover {
        color: dt('tabs.nav.button.hover.color');
    }

    .p-tablist-prev-button {
        inset-inline-start: 0;
    }

    .p-tablist-next-button {
        inset-inline-end: 0;
    }

    .p-tablist-prev-button:dir(rtl),
    .p-tablist-next-button:dir(rtl) {
        transform: rotate(180deg);
    }

    .p-tab {
        flex-shrink: 0;
        cursor: pointer;
        user-select: none;
        position: relative;
        border-style: solid;
        white-space: nowrap;
        gap: dt('tabs.tab.gap');
        background: dt('tabs.tab.background');
        border-width: dt('tabs.tab.border.width');
        border-color: dt('tabs.tab.border.color');
        color: dt('tabs.tab.color');
        padding: dt('tabs.tab.padding');
        font-weight: dt('tabs.tab.font.weight');
        transition:
            background dt('tabs.transition.duration'),
            border-color dt('tabs.transition.duration'),
            color dt('tabs.transition.duration'),
            outline-color dt('tabs.transition.duration'),
            box-shadow dt('tabs.transition.duration');
        margin: dt('tabs.tab.margin');
        outline-color: transparent;
    }

    .p-tab:not(.p-disabled):focus-visible {
        z-index: 1;
        box-shadow: dt('tabs.tab.focus.ring.shadow');
        outline: dt('tabs.tab.focus.ring.width') dt('tabs.tab.focus.ring.style') dt('tabs.tab.focus.ring.color');
        outline-offset: dt('tabs.tab.focus.ring.offset');
    }

    .p-tab:not(.p-tab-active):not(.p-disabled):hover {
        background: dt('tabs.tab.hover.background');
        border-color: dt('tabs.tab.hover.border.color');
        color: dt('tabs.tab.hover.color');
    }

    .p-tab-active {
        background: dt('tabs.tab.active.background');
        border-color: dt('tabs.tab.active.border.color');
        color: dt('tabs.tab.active.color');
    }

    .p-tabpanels {
        background: dt('tabs.tabpanel.background');
        color: dt('tabs.tabpanel.color');
        padding: dt('tabs.tabpanel.padding');
        outline: 0 none;
    }

    .p-tabpanel:focus-visible {
        box-shadow: dt('tabs.tabpanel.focus.ring.shadow');
        outline: dt('tabs.tabpanel.focus.ring.width') dt('tabs.tabpanel.focus.ring.style') dt('tabs.tabpanel.focus.ring.color');
        outline-offset: dt('tabs.tabpanel.focus.ring.offset');
    }

    .p-tablist-active-bar {
        z-index: 1;
        display: block;
        position: absolute;
        inset-block-end: dt('tabs.active.bar.bottom');
        height: dt('tabs.active.bar.height');
        background: dt('tabs.active.bar.background');
        transition: 250ms cubic-bezier(0.35, 0, 0.25, 1);
    }
`,fe={root:function(t){var s=t.props;return["p-tabs p-component",{"p-tabs-scrollable":s.scrollable}]}},ve=L.extend({name:"tabs",style:pe,classes:fe}),he={name:"BaseTabs",extends:P,props:{value:{type:[String,Number],default:void 0},lazy:{type:Boolean,default:!1},scrollable:{type:Boolean,default:!1},showNavigators:{type:Boolean,default:!0},tabindex:{type:Number,default:0},selectOnFocus:{type:Boolean,default:!1}},style:ve,provide:function(){return{$pcTabs:this,$parentInstance:this}}},vt={name:"Tabs",extends:he,inheritAttrs:!1,emits:["update:value"],data:function(){return{d_value:this.value}},watch:{value:function(t){this.d_value=t}},methods:{updateValue:function(t){this.d_value!==t&&(this.d_value=t,this.$emit("update:value",t))},isVertical:function(){return this.orientation==="vertical"}}};function me(e,t,s,i,u,a){return c(),y("div",v({class:e.cx("root")},e.ptmi("root")),[$(e.$slots,"default")],16)}vt.render=me;var ge={root:"p-tablist",content:"p-tablist-content p-tablist-viewport",tabList:"p-tablist-tab-list",activeBar:"p-tablist-active-bar",prevButton:"p-tablist-prev-button p-tablist-nav-button",nextButton:"p-tablist-next-button p-tablist-nav-button"},ye=L.extend({name:"tablist",classes:ge}),ke={name:"BaseTabList",extends:P,props:{},style:ye,provide:function(){return{$pcTabList:this,$parentInstance:this}}},ht={name:"TabList",extends:ke,inheritAttrs:!1,inject:["$pcTabs"],data:function(){return{isPrevButtonEnabled:!1,isNextButtonEnabled:!0}},resizeObserver:void 0,inkBarObserver:void 0,watch:{showNavigators:function(t){t?this.bindResizeObserver():this.unbindResizeObserver()},activeValue:{flush:"post",handler:function(){this.updateInkBar(),this.bindInkBarObserver()}}},mounted:function(){var t=this;setTimeout(function(){t.updateInkBar(),t.bindInkBarObserver()},150),this.showNavigators&&(this.updateButtonState(),this.bindResizeObserver())},updated:function(){this.showNavigators&&this.updateButtonState()},beforeUnmount:function(){this.unbindResizeObserver(),this.unbindInkBarObserver()},methods:{onScroll:function(t){this.showNavigators&&this.updateButtonState(),t.preventDefault()},onPrevButtonClick:function(){var t=this.$refs.content,s=this.getVisibleButtonWidths(),i=q(t)-s,u=Math.abs(t.scrollLeft),a=i*.8,b=u-a,h=Math.max(b,0);t.scrollLeft=nt(t)?-1*h:h},onNextButtonClick:function(){var t=this.$refs.content,s=this.getVisibleButtonWidths(),i=q(t)-s,u=Math.abs(t.scrollLeft),a=i*.8,b=u+a,h=t.scrollWidth-i,w=Math.min(b,h);t.scrollLeft=nt(t)?-1*w:w},bindResizeObserver:function(){var t=this;this.resizeObserver=new ResizeObserver(function(){return t.updateButtonState()}),this.resizeObserver.observe(this.$refs.list)},unbindResizeObserver:function(){var t;(t=this.resizeObserver)===null||t===void 0||t.unobserve(this.$refs.list),this.resizeObserver=void 0},bindInkBarObserver:function(){var t=this;this.unbindInkBarObserver();var s=this.$refs.content,i=D(s,'[data-pc-name="tab"][data-p-active="true"]');i&&(this.inkBarObserver=new ResizeObserver(function(){return t.updateInkBar()}),this.inkBarObserver.observe(i))},unbindInkBarObserver:function(){var t;(t=this.inkBarObserver)===null||t===void 0||t.disconnect(),this.inkBarObserver=void 0},updateInkBar:function(){var t=this.$refs,s=t.content,i=t.inkbar,u=t.tabs;if(i){var a=D(s,'[data-pc-name="tab"][data-p-active="true"]');this.$pcTabs.isVertical()?(i.style.height=wt(a)+"px",i.style.top=I(a).top-I(u).top+"px"):(i.style.width=_t(a)+"px",i.style.left=I(a).left-I(u).left+"px")}},updateButtonState:function(){var t=this.$refs,s=t.list,i=t.content,u=i.scrollTop,a=i.scrollWidth,b=i.scrollHeight,h=i.offsetWidth,w=i.offsetHeight,C=Math.abs(i.scrollLeft),A=[q(i),Tt(i)],H=A[0],T=A[1];this.$pcTabs.isVertical()?(this.isPrevButtonEnabled=u!==0,this.isNextButtonEnabled=s.offsetHeight>=w&&parseInt(u)!==b-T):(this.isPrevButtonEnabled=C!==0,this.isNextButtonEnabled=s.offsetWidth>=h&&parseInt(C)!==a-H)},getVisibleButtonWidths:function(){var t=this.$refs,s=t.prevButton,i=t.nextButton,u=0;return this.showNavigators&&(u=((s==null?void 0:s.offsetWidth)||0)+((i==null?void 0:i.offsetWidth)||0)),u}},computed:{templates:function(){return this.$pcTabs.$slots},activeValue:function(){return this.$pcTabs.d_value},showNavigators:function(){return this.$pcTabs.showNavigators},prevButtonAriaLabel:function(){return this.$primevue.config.locale.aria?this.$primevue.config.locale.aria.previous:void 0},nextButtonAriaLabel:function(){return this.$primevue.config.locale.aria?this.$primevue.config.locale.aria.next:void 0},dataP:function(){return bt({scrollable:this.$pcTabs.scrollable})}},components:{ChevronLeftIcon:Wt,ChevronRightIcon:jt},directives:{ripple:ct}},$e=["data-p"],Te=["aria-label","tabindex"],we=["data-p"],_e=["aria-orientation"],xe=["aria-label","tabindex"];function Be(e,t,s,i,u,a){var b=pt("ripple");return c(),y("div",v({ref:"list",class:e.cx("root"),"data-p":a.dataP},e.ptmi("root")),[a.showNavigators&&u.isPrevButtonEnabled?K((c(),y("button",v({key:0,ref:"prevButton",type:"button",class:e.cx("prevButton"),"aria-label":a.prevButtonAriaLabel,tabindex:a.$pcTabs.tabindex,onClick:t[0]||(t[0]=function(){return a.onPrevButtonClick&&a.onPrevButtonClick.apply(a,arguments)})},e.ptm("prevButton"),{"data-pc-group-section":"navigator"}),[(c(),m(M(a.templates.previcon||"ChevronLeftIcon"),v({"aria-hidden":"true"},e.ptm("prevIcon")),null,16))],16,Te)),[[b]]):B("",!0),f("div",v({ref:"content",class:e.cx("content"),onScroll:t[1]||(t[1]=function(){return a.onScroll&&a.onScroll.apply(a,arguments)}),"data-p":a.dataP},e.ptm("content")),[f("div",v({ref:"tabs",class:e.cx("tabList"),role:"tablist","aria-orientation":a.$pcTabs.orientation||"horizontal"},e.ptm("tabList")),[$(e.$slots,"default"),f("span",v({ref:"inkbar",class:e.cx("activeBar"),role:"presentation","aria-hidden":"true"},e.ptm("activeBar")),null,16)],16,_e)],16,we),a.showNavigators&&u.isNextButtonEnabled?K((c(),y("button",v({key:1,ref:"nextButton",type:"button",class:e.cx("nextButton"),"aria-label":a.nextButtonAriaLabel,tabindex:a.$pcTabs.tabindex,onClick:t[2]||(t[2]=function(){return a.onNextButtonClick&&a.onNextButtonClick.apply(a,arguments)})},e.ptm("nextButton"),{"data-pc-group-section":"navigator"}),[(c(),m(M(a.templates.nexticon||"ChevronRightIcon"),v({"aria-hidden":"true"},e.ptm("nextIcon")),null,16))],16,xe)),[[b]]):B("",!0)],16,$e)}ht.render=Be;var Le={root:function(t){var s=t.instance,i=t.props;return["p-tab",{"p-tab-active":s.active,"p-disabled":i.disabled}]}},Pe=L.extend({name:"tab",classes:Le}),Ce={name:"BaseTab",extends:P,props:{value:{type:[String,Number],default:void 0},disabled:{type:Boolean,default:!1},as:{type:[String,Object],default:"BUTTON"},asChild:{type:Boolean,default:!1}},style:Pe,provide:function(){return{$pcTab:this,$parentInstance:this}}},j={name:"Tab",extends:Ce,inheritAttrs:!1,inject:["$pcTabs","$pcTabList"],methods:{onFocus:function(){this.$pcTabs.selectOnFocus&&this.changeActiveValue()},onClick:function(){this.changeActiveValue()},onKeydown:function(t){switch(t.code){case"ArrowRight":this.onArrowRightKey(t);break;case"ArrowLeft":this.onArrowLeftKey(t);break;case"Home":this.onHomeKey(t);break;case"End":this.onEndKey(t);break;case"PageDown":this.onPageDownKey(t);break;case"PageUp":this.onPageUpKey(t);break;case"Enter":case"NumpadEnter":case"Space":this.onEnterKey(t);break}},onArrowRightKey:function(t){var s=this.findNextTab(t.currentTarget);s?this.changeFocusedTab(t,s):this.onHomeKey(t),t.preventDefault()},onArrowLeftKey:function(t){var s=this.findPrevTab(t.currentTarget);s?this.changeFocusedTab(t,s):this.onEndKey(t),t.preventDefault()},onHomeKey:function(t){var s=this.findFirstTab();this.changeFocusedTab(t,s),t.preventDefault()},onEndKey:function(t){var s=this.findLastTab();this.changeFocusedTab(t,s),t.preventDefault()},onPageDownKey:function(t){this.scrollInView(this.findLastTab()),t.preventDefault()},onPageUpKey:function(t){this.scrollInView(this.findFirstTab()),t.preventDefault()},onEnterKey:function(t){this.changeActiveValue()},findNextTab:function(t){var s=arguments.length>1&&arguments[1]!==void 0?arguments[1]:!1,i=s?t:t.nextElementSibling;return i?E(i,"data-p-disabled")||E(i,"data-pc-section")==="activebar"?this.findNextTab(i):D(i,'[data-pc-name="tab"]'):null},findPrevTab:function(t){var s=arguments.length>1&&arguments[1]!==void 0?arguments[1]:!1,i=s?t:t.previousElementSibling;return i?E(i,"data-p-disabled")||E(i,"data-pc-section")==="activebar"?this.findPrevTab(i):D(i,'[data-pc-name="tab"]'):null},findFirstTab:function(){return this.findNextTab(this.$pcTabList.$refs.tabs.firstElementChild,!0)},findLastTab:function(){return this.findPrevTab(this.$pcTabList.$refs.tabs.lastElementChild,!0)},changeActiveValue:function(){this.$pcTabs.updateValue(this.value)},changeFocusedTab:function(t,s){xt(s),this.scrollInView(s)},scrollInView:function(t){var s;t==null||(s=t.scrollIntoView)===null||s===void 0||s.call(t,{block:"nearest"})}},computed:{active:function(){var t;return ft((t=this.$pcTabs)===null||t===void 0?void 0:t.d_value,this.value)},id:function(){var t;return"".concat((t=this.$pcTabs)===null||t===void 0?void 0:t.$id,"_tab_").concat(this.value)},ariaControls:function(){var t;return"".concat((t=this.$pcTabs)===null||t===void 0?void 0:t.$id,"_tabpanel_").concat(this.value)},attrs:function(){return v(this.asAttrs,this.a11yAttrs,this.ptmi("root",this.ptParams))},asAttrs:function(){return this.as==="BUTTON"?{type:"button",disabled:this.disabled}:void 0},a11yAttrs:function(){return{id:this.id,tabindex:this.active?this.$pcTabs.tabindex:-1,role:"tab","aria-selected":this.active,"aria-controls":this.ariaControls,"data-pc-name":"tab","data-p-disabled":this.disabled,"data-p-active":this.active,onFocus:this.onFocus,onKeydown:this.onKeydown}},ptParams:function(){return{context:{active:this.active}}},dataP:function(){return bt({active:this.active})}},directives:{ripple:ct}};function Ae(e,t,s,i,u,a){var b=pt("ripple");return e.asChild?$(e.$slots,"default",{key:1,dataP:a.dataP,class:J(e.cx("root")),active:a.active,a11yAttrs:a.a11yAttrs,onClick:a.onClick}):K((c(),m(M(e.as),v({key:0,class:e.cx("root"),"data-p":a.dataP,onClick:a.onClick},a.attrs),{default:p(function(){return[$(e.$slots,"default")]}),_:3},16,["class","data-p","onClick"])),[[b]])}j.render=Ae;var Ve={root:"p-tabpanels"},Ie=L.extend({name:"tabpanels",classes:Ve}),Ee={name:"BaseTabPanels",extends:P,props:{},style:Ie,provide:function(){return{$pcTabPanels:this,$parentInstance:this}}},mt={name:"TabPanels",extends:Ee,inheritAttrs:!1};function Se(e,t,s,i,u,a){return c(),y("div",v({class:e.cx("root"),role:"presentation"},e.ptmi("root")),[$(e.$slots,"default")],16)}mt.render=Se;var Ne={root:function(t){var s=t.instance;return["p-tabpanel",{"p-tabpanel-active":s.active}]}},Oe=L.extend({name:"tabpanel",classes:Ne}),ze={name:"BaseTabPanel",extends:P,props:{value:{type:[String,Number],default:void 0},as:{type:[String,Object],default:"DIV"},asChild:{type:Boolean,default:!1},header:null,headerStyle:null,headerClass:null,headerProps:null,headerActionProps:null,contentStyle:null,contentClass:null,contentProps:null,disabled:Boolean},style:Oe,provide:function(){return{$pcTabPanel:this,$parentInstance:this}}},Q={name:"TabPanel",extends:ze,inheritAttrs:!1,inject:["$pcTabs"],computed:{active:function(){var t;return ft((t=this.$pcTabs)===null||t===void 0?void 0:t.d_value,this.value)},id:function(){var t;return"".concat((t=this.$pcTabs)===null||t===void 0?void 0:t.$id,"_tabpanel_").concat(this.value)},ariaLabelledby:function(){var t;return"".concat((t=this.$pcTabs)===null||t===void 0?void 0:t.$id,"_tab_").concat(this.value)},attrs:function(){return v(this.a11yAttrs,this.ptmi("root",this.ptParams))},a11yAttrs:function(){var t;return{id:this.id,tabindex:(t=this.$pcTabs)===null||t===void 0?void 0:t.tabindex,role:"tabpanel","aria-labelledby":this.ariaLabelledby,"data-pc-name":"tabpanel","data-p-active":this.active}},ptParams:function(){return{context:{active:this.active}}}}};function De(e,t,s,i,u,a){var b,h;return a.$pcTabs?(c(),y(R,{key:1},[e.asChild?$(e.$slots,"default",{key:1,class:J(e.cx("root")),active:a.active,a11yAttrs:a.a11yAttrs}):(c(),y(R,{key:0},[!((b=a.$pcTabs)!==null&&b!==void 0&&b.lazy)||a.active?K((c(),m(M(e.as),v({key:0,class:e.cx("root")},a.attrs),{default:p(function(){return[$(e.$slots,"default")]}),_:3},16,["class"])),[[Bt,(h=a.$pcTabs)!==null&&h!==void 0&&h.lazy?!0:a.active]]):B("",!0)],64))],64)):$(e.$slots,"default",{key:0})}Q.render=De;const Ke=Z({__name:"AppPaginator",props:{first:{},rows:{},totalRecords:{},rowsPerPageOptions:{default:()=>[15,30,50]}},emits:["page"],setup(e,{emit:t}){const s=t;return(i,u)=>(c(),m(n(Yt),{first:e.first,rows:e.rows,"total-records":e.totalRecords,"rows-per-page-options":e.rowsPerPageOptions,template:"FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport","current-page-report-template":"{first}-{last} of {totalRecords}",class:"text-sm",onPage:u[0]||(u[0]=a=>s("page",a))},{firstpagelinkicon:p(()=>[d(n(ae),{size:14,"aria-hidden":"true"})]),prevpagelinkicon:p(()=>[d(n(ee),{size:14,"aria-hidden":"true"})]),nextpagelinkicon:p(()=>[d(n(Ot),{size:14,"aria-hidden":"true"})]),lastpagelinkicon:p(()=>[d(n(te),{size:14,"aria-hidden":"true"})]),_:1},8,["first","rows","total-records","rows-per-page-options"]))}}),ut=Z({__name:"CodeEditor",props:Ct({readonly:{type:Boolean},minHeight:{default:"16rem"},ariaLabel:{default:"HTML editor"}},{modelValue:{default:""},modelModifiers:{}}),emits:["update:modelValue"],setup(e){const t=At({loader:()=>Vt(()=>import("./CodeEditorImpl-CLQLEZHd.js"),__vite__mapDeps([0,1,2])),loadingComponent:{render:()=>null}}),s=Lt(e,"modelValue");return(i,u)=>(c(),m(Pt,null,{fallback:p(()=>[d(n(zt),{height:e.minHeight,class:"rounded-md"},null,8,["height"])]),default:p(()=>[d(n(t),{modelValue:s.value,"onUpdate:modelValue":u[0]||(u[0]=a=>s.value=a),readonly:e.readonly,"min-height":e.minHeight,"aria-label":e.ariaLabel},null,8,["modelValue","readonly","min-height","aria-label"])]),_:1}))}}),Me={class:"space-y-5"},Re={class:"grid gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"},He={class:"flex aspect-[16/9] items-center justify-center overflow-hidden bg-surface-100 dark:bg-surface-800"},Fe=["src","alt"],qe={class:"flex flex-1 flex-col p-4"},Ue={class:"flex items-start justify-between gap-2"},Ge={class:"min-w-0 truncate font-medium text-ink"},We={class:"mt-1 text-xs text-ink-muted"},je={class:"mt-auto flex justify-end gap-0.5 pt-3"},Qe={class:"grid gap-5 md:grid-cols-2"},Je={key:0,class:"grid grid-cols-[1fr_18rem] gap-5"},Ze={class:"flex flex-col items-center"},Xe={class:"h-[26rem] w-64 overflow-hidden rounded-2xl border-4 border-surface-800 bg-black dark:border-surface-700","data-lint":"tokens-ok"},Ye=["srcdoc"],ta={class:"mx-auto h-[24rem] w-full max-w-xs overflow-hidden rounded-2xl border-4 border-surface-800 bg-black dark:border-surface-700","data-lint":"tokens-ok"},ea=["srcdoc"],W=12,Ia=Z({__name:"Templates",setup(e){const t=re(),s=Ht(),i=Dt(),u=Qt("(min-width: 1024px)"),a=it({queryKey:["templates"],queryFn:z.list}),b=oe(a.data,{match:(o,r)=>o.name.toLowerCase().includes(r)}),h=G(0),w=N(()=>b.filtered.value.slice(h.value,h.value+W));function C(o){h.value=o.first}const A=it({queryKey:["assets"],queryFn:ce.list}),H=N(()=>{const o=A.data.value??[];return{titles:o.flatMap(r=>r.titles??[]),media_titles:o.flatMap(r=>r.media_titles??[]),images:o.flatMap(r=>r.images??[]),videos:o.flatMap(r=>r.videos??[])}}),T=G(!1),_=G(null),g=le(be,dt),{values:k}=g,gt=N(()=>(a.data.value??[]).some(o=>o.is_default&&o.id!==_.value));function F(o,r,l,V){let x=o,at=0;for(;x.includes(r);)x=x.replace(r,l.length?l[at%l.length]:V),at++;return x}const X=N(()=>{let o=k.html_content;if(!o.trim())return'<div style="padding:24px;color:#888;text-align:center;font-family:system-ui,sans-serif;">Enter HTML to see a preview</div>';const r=H.value;return o=o.replace(/\{\{TITLE\}\}/g,r.titles[0]??"Now streaming"),o=F(o,"{{MEDIA_TITLE}}",r.media_titles,"Episode 4 preview"),o=F(o,"{{IMAGE}}",r.images,"https://placehold.co/600x400/111/fff?text=Thumbnail"),o=F(o,"{{VIDEO}}",r.videos,""),o});function Y(){_.value=null,g.reset(dt()),T.value=!0}function yt(o){_.value=o.id,g.reset({name:o.name,html_content:o.html_content,thumbnail_url:o.thumbnail_url??"",is_default:o.is_default}),T.value=!0}async function tt(){try{if(!await g.submit(async r=>{const l={name:r.name,html_content:r.html_content,thumbnail_url:r.thumbnail_url||void 0,is_default:r.is_default};await(_.value?z.update(_.value,l):z.create(l))}))return;T.value=!1,i.invalidateQueries({queryKey:["templates"]}),t.success("Template saved")}catch(o){t.error("Save failed",o instanceof Nt?o.message:"Could not save the template.")}}const et=Ft({mutationFn:o=>z.remove(o),onSuccess:()=>{i.invalidateQueries({queryKey:["templates"]}),t.success("Template deleted")},onError:()=>t.error("Delete failed")}),kt=de(et);function $t(o){s({entity:"template",name:o.name,onAccept:()=>et.mutate(o.id)})}return(o,r)=>(c(),y("div",Me,[d(Kt,{title:"Templates",description:"HTML shells rendered as the landing-page overlay on your money sites."},{actions:p(()=>[d(qt,{modelValue:n(b).query.value,"onUpdate:modelValue":r[0]||(r[0]=l=>n(b).query.value=l),placeholder:"Search templates","aria-label":"Search templates"},null,8,["modelValue"]),d(n(S),{label:"Add template",class:"press",onClick:Y},{icon:p(({class:l})=>[d(n(Zt),{class:J(l),size:16,"aria-hidden":"true"},null,8,["class"])]),_:1})]),_:1}),n(a).isLoading.value?(c(),m(Rt,{key:0,variant:"cards",count:3})):n(a).isError.value?(c(),m(Mt,{key:1,title:"Could not load templates",error:n(a).error.value,retry:()=>n(a).refetch()},null,8,["error","retry"])):n(b).total.value?(c(),y(R,{key:3},[f("ul",Re,[(c(!0),y(R,null,Et(w.value,l=>{var V;return c(),y("li",{key:l.id,class:"flex flex-col overflow-hidden rounded-xl border border-line bg-surface"},[f("div",He,[l.thumbnail_url?(c(),y("img",{key:0,src:l.thumbnail_url,alt:`${l.name} preview`,class:"h-full w-full object-cover",loading:"lazy"},null,8,Fe)):(c(),m(n(rt),{key:1,size:28,class:"text-ink-muted","aria-hidden":"true"}))]),f("div",qe,[f("div",Ue,[f("h3",Ge,st(l.name),1),l.is_default?(c(),m(ie,{key:0,label:"Default",tone:"success"})):B("",!0)]),f("p",We,st(n(ue)(((V=l.html_content)==null?void 0:V.length)??0))+" characters of HTML",1),f("div",je,[d(lt,{icon:n(Jt),label:`Edit ${l.name}`,onClick:x=>yt(l)},null,8,["icon","label","onClick"]),d(lt,{icon:n(Ut),label:`Delete ${l.name}`,severity:"danger",loading:n(kt)(l.id),onClick:x=>$t(l)},null,8,["icon","label","loading","onClick"])])])])}),128))]),n(b).total.value>W?(c(),m(Ke,{key:0,first:h.value,rows:W,"total-records":n(b).total.value,"rows-per-page-options":[12],class:"rounded-xl border border-line bg-surface",onPage:C},null,8,["first","total-records"])):B("",!0)],64)):(c(),m(ne,{key:2,icon:n(rt),title:n(b).query.value?`No templates match “${n(b).query.value}”`:"No templates yet",description:n(b).query.value?"Try a different search term.":"A template is the HTML the overlay renders over the money page."},It({_:2},[n(b).query.value?void 0:{name:"action",fn:p(()=>[d(n(S),{label:"Add your first template",size:"small",onClick:Y})]),key:"0"}]),1032,["icon","title","description"])),d(Xt,{visible:T.value,"onUpdate:visible":r[8]||(r[8]=l=>T.value=l),header:_.value?"Edit template":"Add template",size:"xl",maximizable:"",dirty:n(g).isDirty.value,busy:n(g).submitting.value},{footer:p(({requestClose:l})=>[d(n(S),{label:"Cancel",text:"",severity:"secondary",onClick:l},null,8,["onClick"]),d(n(S),{label:"Save",loading:n(g).submitting.value,class:"press",onClick:tt},null,8,["loading"])]),default:p(()=>[f("form",{class:"space-y-5",novalidate:"",onSubmit:St(tt,["prevent"])},[f("div",Qe,[d(O,v({label:"Name",required:""},n(g).field("name")),{default:p(()=>[d(ot,{modelValue:n(k).name,"onUpdate:modelValue":r[1]||(r[1]=l=>n(k).name=l),placeholder:"Streaming overlay",autofocus:"",onBlur:r[2]||(r[2]=l=>n(g).field("name").onBlur())},null,8,["modelValue"])]),_:1},16),d(O,v({label:"Thumbnail URL",optional:"",help:"template.thumbnail_url"},n(g).field("thumbnail_url")),{default:p(()=>[d(ot,{modelValue:n(k).thumbnail_url,"onUpdate:modelValue":r[3]||(r[3]=l=>n(k).thumbnail_url=l),type:"url",placeholder:"https://cdn.site.com/preview.png",onBlur:r[4]||(r[4]=l=>n(g).field("thumbnail_url").onBlur())},null,8,["modelValue"])]),_:1},16)]),n(u)?(c(),y("div",Je,[d(O,v({label:"HTML",required:"",help:"template.html_content",hint:"Placeholders: {{TITLE}}, {{MEDIA_TITLE}}, {{IMAGE}}, {{VIDEO}}"},n(g).field("html_content")),{default:p(()=>[d(ut,{modelValue:n(k).html_content,"onUpdate:modelValue":r[5]||(r[5]=l=>n(k).html_content=l),"min-height":"24rem","aria-label":"Template HTML"},null,8,["modelValue"])]),_:1},16),f("div",Ze,[r[9]||(r[9]=f("p",{class:"mb-2 text-xs font-medium text-ink-muted"},"Live preview",-1)),f("div",Xe,[f("iframe",{srcdoc:X.value,sandbox:"allow-scripts",class:"h-full w-full border-0 bg-white","data-lint":"tokens-ok",title:"Template preview"},null,8,Ye)])])])):(c(),m(n(vt),{key:1,value:"code"},{default:p(()=>[d(n(ht),null,{default:p(()=>[d(n(j),{value:"code"},{default:p(()=>[...r[10]||(r[10]=[U("HTML",-1)])]),_:1}),d(n(j),{value:"preview"},{default:p(()=>[...r[11]||(r[11]=[U("Preview",-1)])]),_:1})]),_:1}),d(n(mt),null,{default:p(()=>[d(n(Q),{value:"code"},{default:p(()=>[d(O,v({label:"HTML",required:"",help:"template.html_content",hint:"Placeholders: {{TITLE}}, {{MEDIA_TITLE}}, {{IMAGE}}, {{VIDEO}}"},n(g).field("html_content")),{default:p(()=>[d(ut,{modelValue:n(k).html_content,"onUpdate:modelValue":r[6]||(r[6]=l=>n(k).html_content=l),"min-height":"18rem","aria-label":"Template HTML"},null,8,["modelValue"])]),_:1},16)]),_:1}),d(n(Q),{value:"preview"},{default:p(()=>[f("div",ta,[f("iframe",{srcdoc:X.value,sandbox:"allow-scripts",class:"h-full w-full border-0 bg-white","data-lint":"tokens-ok",title:"Template preview"},null,8,ea)])]),_:1})]),_:1})]),_:1})),d(se,{modelValue:n(k).is_default,"onUpdate:modelValue":r[7]||(r[7]=l=>n(k).is_default=l),label:"Use as the default template",help:"template.is_default"},null,8,["modelValue"]),n(k).is_default&&gt.value?(c(),m(n(Gt),{key:2,severity:"info",closable:!1,size:"small"},{default:p(()=>[...r[12]||(r[12]=[U(" Saving moves the default here from the template that currently holds it. ",-1)])]),_:1})):B("",!0)],32)]),_:1},8,["visible","header","dirty","busy"])]))}});export{Ia as default};

import type React from 'react';
// Teksteditor met opmaak, zoals op de website: vet, cursief, onderstreept, doorhalen,
// opsomming, genummerde lijst en citaat. Draait in een WebView (contenteditable) en levert HTML.
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

// De typen van WebView passen niet goed bij deze React-versie; het onderdeel zelf werkt gewoon.
const WV = WebView as unknown as React.ComponentType<any>;
import { C, FONT } from '../lib/theme';
import { Icon } from './ui';

export type RichValue = { html: string; text: string };
export type RichEditorRef = { run: (c: Cmd) => void; clear: () => void; setHtml: (h: string) => void; focus: () => void; blur: () => void; mention: (name: string) => void };
export type RichState = Partial<Record<Cmd, boolean>>;
export type Cmd = 'bold' | 'italic' | 'underline' | 'strikeThrough' | 'insertUnorderedList' | 'insertOrderedList' | 'quote' | 'removeFormat';

const page = (ph: string, html: string, pad: number) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
html,body{margin:0;padding:0;background:transparent}
body{font:16px/1.45 -apple-system,system-ui,sans-serif;color:${C.ink};-webkit-text-size-adjust:100%}
#e{outline:none;padding:${pad}px;min-height:22px;word-wrap:break-word;overflow-wrap:anywhere}
#e.empty:before{content:attr(data-ph);color:${C.muted};position:absolute;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;left:${pad}px;right:${pad}px}
ul,ol{margin:2px 0;padding-left:22px} li{margin:1px 0}
blockquote{margin:4px 0;padding:6px 10px;border-left:3px solid rgba(16,24,40,0.18);background:${C.raised};border-radius:8px;color:${C.ink2}}
a{color:${C.accentText}}
</style></head><body><div id="e" contenteditable="true" data-ph="${ph.replace(/"/g, '&quot;')}"></div>
<script>
var e=document.getElementById('e');e.innerHTML=${JSON.stringify(html)};
function send(o){window.ReactNativeWebView.postMessage(JSON.stringify(o))}
function empty(){return !e.textContent.trim()&&!e.querySelector('li,img')}
function post(){if(e.innerHTML==='<br>')e.innerHTML='';e.classList.toggle('empty',empty());send({t:'change',html:empty()?'':e.innerHTML,text:empty()?'':e.innerText.replace(/\\u00a0/g,' ').replace(/\\n{3,}/g,'\\n\\n').trim(),h:e.offsetHeight})}
function state(){var s={};['bold','italic','underline','strikeThrough','insertUnorderedList','insertOrderedList'].forEach(function(c){try{s[c]=document.queryCommandState(c)}catch(_){}});try{s.quote=String(document.queryCommandValue('formatBlock')).toLowerCase()==='blockquote'}catch(_){}send({t:'state',s:s})}
e.addEventListener('input',function(){post();state()});
document.addEventListener('selectionchange',state);
e.addEventListener('focus',function(){send({t:'focus',v:true})});
e.addEventListener('blur',function(){send({t:'focus',v:false})});
e.addEventListener('paste',function(ev){ev.preventDefault();document.execCommand('insertText',false,ev.clipboardData.getData('text/plain'))});
window.cmd=function(c){e.focus();if(c==='quote'){var q=String(document.queryCommandValue('formatBlock')).toLowerCase()==='blockquote';document.execCommand('formatBlock',false,q?'div':'blockquote')}else document.execCommand(c,false,null);post();state()};
window.setHtml=function(h){e.innerHTML=h;post();state()};
window.mention=function(name){e.focus();var s=getSelection();if(!s.rangeCount)return;var n=s.anchorNode,off=s.anchorOffset;if(!n||n.nodeType!==3)return;var m=n.textContent.slice(0,off).match(/@([^\\s\\u00a0@]{0,20})$/);if(!m)return;var r=document.createRange();r.setStart(n,off-m[0].length);r.setEnd(n,off);r.deleteContents();var t=document.createTextNode('@'+name+'\\u00a0');r.insertNode(t);var r2=document.createRange();r2.setStartAfter(t);r2.collapse(true);s.removeAllRanges();s.addRange(r2);post()};
new ResizeObserver(post).observe(e);post();
</script></body></html>`;

export const RichEditor = forwardRef<
  RichEditorRef,
  { placeholder: string; initialHtml?: string; onChange: (v: RichValue) => void; onState?: (s: RichState) => void; onFocus?: (f: boolean) => void; minHeight?: number; maxHeight?: number; pad?: number }
>(function RichEditor({ placeholder, initialHtml = '', onChange, onState, onFocus, minHeight = 44, maxHeight = 220, pad = 12 }, ref) {
  const web = useRef<{ injectJavaScript: (js: string) => void }>(null);
  const [h, setH] = useState(minHeight);
  // De pagina wordt maar één keer opgebouwd; daarna praat de app er via JavaScript mee.
  const source = useMemo(() => ({ html: page(placeholder, initialHtml, pad) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (js: string) => web.current?.injectJavaScript(js + ';true;');

  useImperativeHandle(ref, () => ({
    run: (c) => run('cmd(' + JSON.stringify(c) + ')'),
    clear: () => run('setHtml("")'),
    setHtml: (x) => run('setHtml(' + JSON.stringify(x) + ')'),
    focus: () => run('e.focus()'),
    blur: () => run('e.blur()'),
    mention: (name) => run('mention(' + JSON.stringify(name) + ')'),
  }));

  return (
    <View style={{ height: Math.max(minHeight, Math.min(h, maxHeight)) }}>
      <WV
        ref={web}
        originWhitelist={['*']}
        source={source}
        style={{ backgroundColor: 'transparent' }}
        containerStyle={{ backgroundColor: 'transparent' }}
        scrollEnabled={h > maxHeight}
        hideKeyboardAccessoryView
        keyboardDisplayRequiresUserAction={false}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustContentInsets={false}
        contentInset={{ top: 0, left: 0, bottom: 0, right: 0 }}
        javaScriptEnabled
        onMessage={(ev: { nativeEvent: { data: string } }) => {
          let m: any;
          try {
            m = JSON.parse(ev.nativeEvent.data);
          } catch {
            return;
          }
          if (m.t === 'change') {
            setH(Math.ceil(m.h || 0));
            onChange({ html: m.html, text: m.text });
          } else if (m.t === 'state') onState?.(m.s);
          else if (m.t === 'focus') onFocus?.(!!m.v);
        }}
      />
    </View>
  );
});

const BTNS: { c: Cmd; label?: string; icon?: any; style?: object; a11y: string }[] = [
  { c: 'bold', label: 'B', style: { fontFamily: FONT.sb }, a11y: 'Vet' },
  { c: 'italic', label: 'I', style: { fontFamily: FONT.ri }, a11y: 'Cursief' },
  { c: 'underline', label: 'U', style: { textDecorationLine: 'underline' }, a11y: 'Onderstrepen' },
  { c: 'strikeThrough', label: 'S', style: { textDecorationLine: 'line-through' }, a11y: 'Doorhalen' },
  { c: 'insertUnorderedList', icon: 'list', a11y: 'Opsomming' },
  { c: 'insertOrderedList', label: '1.', a11y: 'Genummerde lijst' },
  { c: 'quote', icon: 'chatbox-ellipses-outline', a11y: 'Citaat' },
  { c: 'removeFormat', icon: 'close-circle-outline', a11y: 'Opmaak wissen' },
];

/** Knoppenbalk bij de editor. */
export function RichToolbar({ editor, state }: { editor: React.RefObject<RichEditorRef | null>; state: RichState }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={st.bar}>
      {BTNS.map((b) => {
        const on = !!state[b.c];
        return (
          <Pressable
            key={b.c}
            onPress={() => editor.current?.run(b.c)}
            style={({ pressed }) => [st.btn, on && st.on, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={b.a11y}
            accessibilityState={{ selected: on }}
          >
            {b.icon ? <Icon name={b.icon} size={18} color={on ? C.white : C.ink} /> : <Text style={[st.t, b.style, on && { color: C.white }]}>{b.label}</Text>}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  bar: { gap: 6, alignItems: 'center' },
  field: { backgroundColor: C.raised, borderRadius: 16, borderCurve: 'continuous', overflow: 'hidden' },
  fieldBar: { padding: 8, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  btn: { width: 36, height: 32, borderRadius: 8, backgroundColor: 'rgba(16,24,40,0.06)', alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: C.ink },
  t: { fontFamily: FONT.m, fontSize: 16, lineHeight: 20, color: C.ink },
});

/** Invoerveld met label en knoppenbalk, voor formulieren (nieuwe vraag, bewerken). */
export function RichField({ label, placeholder, initialHtml, onChange, minHeight = 160 }: { label: string; placeholder: string; initialHtml?: string; onChange: (v: RichValue) => void; minHeight?: number }) {
  const ed = useRef<RichEditorRef>(null);
  const [fmt, setFmt] = useState<RichState>({});
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: FONT.m, fontSize: 13, lineHeight: 18, color: C.ink2 }}>{label}</Text>
      <View style={st.field}>
        <View style={st.fieldBar}>
          <RichToolbar editor={ed} state={fmt} />
        </View>
        <RichEditor ref={ed} placeholder={placeholder} initialHtml={initialHtml} onChange={onChange} onState={setFmt} minHeight={minHeight} maxHeight={420} pad={14} />
      </View>
    </View>
  );
}

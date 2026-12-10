const $=id=>document.getElementById(id),fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function parts(d){return Object.fromEntries(fmt.formatToParts(d).map(p=>[p.type,p.value]))}let n=parts(new Date());
$('date').value=`${n.year}-${n.month}-${n.day}`;
$('time').value=`${n.hour}:${n.minute}`;
function stamp(){let s=$('date').value+'T'+$('time').value;let base=Date.parse(s+'Z');for(let h of [5,6]){let t=base+h*3600000,p=parts(new Date(t));if(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`===s)return Math.floor(t/1000)}throw Error('Select a valid Wichita departure time.')}function loc(s){s=s.trim();return /wichita|,\s*[A-Z]{2}\b/i.test(s)?s:s+', Wichita, KS'}function link() {
    return 'https://www.google.com/maps/dir/?api=1'
        + '&origin=' + encodeURIComponent(loc($('from').value))
        + '&destination=' + encodeURIComponent(loc($('to').value))
        + '&travelmode=transit'
        + '&data=!4m7!4m6!2m3!6e0!7e2!8j' + stamp() + '!3e3';
}
$('trip').onsubmit=e=>{e.preventDefault();try{window.open(link(),'_blank','noopener');
$('status').textContent=''}catch(e){$('status').textContent=e.message}};
$('copy').onclick=async()=>{if(!$('trip').reportValidity())return;try{await navigator.clipboard.writeText(link());
$('status').textContent='Trip link copied.'}catch(e){$('status').textContent=e.message}};
$('swap').onclick=()=>{[$('from').value,$('to').value]=[$('to').value,$('from').value]};
$('clear').onclick=()=>{$('from').value=$('to').value=$('status').textContent='';
$('from').focus()};
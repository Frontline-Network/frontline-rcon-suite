import { test, expect } from '@playwright/test';
import { collectRuntimeErrors, expectNoHorizontalPageOverflow, openDemoPage } from './helpers.mjs';
const id='76561198000000001';
const root=`/records/players/${id}`;
const originalTitle='Beispiel: Auffälliger Spielername';
const originalFile='Demo: Referenzaufnahme';
const fixture={demo_profile_parity:1,demo_player_evidence:1};
const locales={
 en:{
 tabs:['Overview','Incidents','Evidence','Moderation history','Game history','Logs','Identity'],
 countryName:'Germany',account:'Player & account',changeLanguage:'Change player language',language:'Player language',languageName:'French',
 accountMenu:'Edit account',accountTitle:'Edit player account information',accountName:'Account name',discord:'Discord ID',
 soldierMenu:'Edit soldier',soldierTitle:'Add soldier information',soldierName:'Player name',openOptions:'Open options',
 actions:'Player actions',links:'Links',cancel:'Cancel',save:'Save',close:'Close',
 more:'More incident actions',create:'Create incident',edit:'Edit incident',title:'Title',description:'Description',category:'Category',
 note:'Add note',noteField:'Note',source:'Source',actionSource:'Actions',author:'Author',authorLine:'By Admin Alpha',
 timeline:'Chronological moderation history',search:'Search history',emptyEntries:'No matching entries',reset:'Reset filters',
 counter:/\b1 of \d+ entr(?:y|ies)\b/,moreFilters:'More filters',submittedBy:'Submitted by',evidenceSearch:'Search evidence',
 from:'Added from',until:'Added until',authorChip:'Submitted by:',fromChip:'From 02/01/2020',untilChip:'Until 04/03/2040',
 evidenceCounter:'2 of 2 entries',emptyEvidence:'No matching evidence',storage:'Evidence storage',quota:'0.28 GB / 1 GB',
 addEvidence:'Add evidence',upload:'Screenshot or video',uploadTitle:'Preserve screenshot or clip',fileSize:'1.5 MB',
 linkAction:'Link action',linkActionTitle:'Link executed action',actionHistory:'Action from player history',actionLabel:/Punish(?:ment)?/,
 evidenceActions:'Evidence actions:',removeMenu:'Remove evidence',removeTitle:'Remove original evidence',reason:'Reason for removal',
 emptyCases:'No documented incidents',noEvidence:'No evidence yet',notMember:'Not a member',sessions:'Recorded game sessions',unknownTime:'Unknown time zone',
 conflict:'The incident changed. Reload it before saving.',failure:'The request could not be completed.',
 },
 fr:{
 tabs:['Aperçu','Incidents','Preuves','Historique de modération','Historique de jeu','Journaux','Identité'],
 countryName:'Allemagne',account:'Joueur et compte',changeLanguage:'Modifier la langue du joueur',language:'Langue du joueur',languageName:'français',
 accountMenu:'Modifier le compte',accountTitle:'Modifier le compte du joueur',accountName:'Nom du compte',discord:'ID Discord',
 soldierMenu:'Modifier le soldat',soldierTitle:'Ajouter les informations du soldat',soldierName:'Nom du joueur',openOptions:'Ouvrir les options',
 actions:'Actions sur le joueur',links:'Liens',cancel:'Annuler',save:'Enregistrer',close:'Fermer',
 more:'Autres actions sur l’incident',create:'Créer un incident',edit:'Modifier l’incident',title:'Titre',description:'Description',category:'Catégorie',
 note:'Ajouter une note',noteField:'Note',source:'Source',actionSource:'Mesures',author:'Auteur',authorLine:'Par Admin Alpha',
 timeline:'Historique chronologique de modération',search:'Rechercher dans l’historique',emptyEntries:'Aucune entrée correspondante',reset:'Réinitialiser les filtres',
 counter:/\b1 sur \d+ entr(?:ée|ées)\b/,moreFilters:'Autres filtres',submittedBy:'Déposé par',evidenceSearch:'Rechercher des preuves',
 from:'Ajouté à partir du',until:'Ajouté jusqu’au',authorChip:'Auteur :',fromChip:'À partir du 02/01/2020',untilChip:'Jusqu’au 04/03/2040',
 evidenceCounter:'2 sur 2 entrées',emptyEvidence:'Aucune preuve correspondante',storage:'Stockage des preuves',quota:'0,28 Go / 1 Go',
 addEvidence:'Ajouter une preuve',upload:'Capture d’écran ou vidéo',uploadTitle:'Conserver une capture d’écran ou un extrait vidéo',fileSize:'1,5 Mo',
 linkAction:'Associer une mesure',linkActionTitle:'Associer une mesure exécutée',actionHistory:'Mesure de l’historique du joueur',actionLabel:/Punition|Sanction/,
 evidenceActions:'Actions sur la preuve :',removeMenu:'Supprimer la preuve',removeTitle:'Supprimer la preuve originale',reason:'Motif de la suppression',
 emptyCases:'Aucun incident documenté',noEvidence:'Aucune preuve pour le moment',notMember:'Non membre',sessions:'Sessions de jeu enregistrées',unknownTime:'Fuseau horaire inconnu',
 conflict:'L’incident a été modifié. Rechargez-le avant d’enregistrer.',failure:'La demande n’a pas pu être effectuée.',
 },
};
async function open(page,language,section='',query={},player=id){
 await openDemoPage(page,`/records/players/${player}${section}`,{language,query:{...fixture,...query}});
 await expect(page.locator('html')).toHaveAttribute('lang',language);
  if (page.viewportSize().width < 900) {
    await expect(page.getByRole('button', { name: /^Sections de la fiche du joueur ·/ })).toBeVisible();
  } else {
    await expect(page.getByRole('tab')).toHaveCount(7);
  }
}
async function dialogClose(page,name){
 await page.getByRole('dialog').getByRole('button',{name,exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 if(await page.getByRole('menu').isVisible())await page.getByRole('menu').press('Escape');
 await expect(page.getByRole('menu')).toBeHidden();
}
async function menu(page,opener,item){
 await expect(page.getByRole('menu')).toBeHidden();
 await page.getByRole('button',{name:opener,exact:true}).click();
 await page.getByRole('menuitem',{name:item,exact:true}).click();
 await expect(page.getByRole('menu')).toBeHidden();
}
async function switchLanguage(page,name,language){
 await page.getByRole('button',{name:/^(Sprache|Langue|Language)$/}).click();
 await page.getByRole('menuitem',{name,exact:true}).click();
 await expect(page.locator('html')).toHaveAttribute('lang',language);
 await expect(page.getByRole('menu')).toBeHidden();
}
for(const language of ['en','fr']){
 const t=locales[language];
 test(`${language}: all seven record areas localize controls and retain recorded content`,async({page})=>{
  const errors=collectRuntimeErrors(page);
  await open(page,language);
  for(const name of t.tabs)await expect(page.getByRole('tab',{name,exact:true})).toBeVisible();
  await expect(page.getByRole('img',{name:t.countryName,exact:true}).first()).toHaveAttribute('title',t.countryName);
  const overview=page.getByTestId('player-overview');
  await expect(overview.getByRole('heading',{name:t.account,exact:true})).toBeVisible();
  await expect(overview.getByText('Synthetic note alpha',{exact:true})).toBeVisible();
  await expect(overview.getByText(t.languageName,{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:t.links,exact:true})).toBeVisible();
  await page.getByRole('tab',{name:t.tabs[1],exact:true}).click();
  await expect(page.getByTestId('player-case-workspace')).toContainText(originalTitle);
  await expect(page.getByRole('button',{name:t.create,exact:true})).toBeVisible();
  await page.getByRole('tab',{name:t.tabs[2],exact:true}).click();
  await expect(page.getByTestId('evidence-collection')).toContainText(originalFile);
  await expect(page.getByRole('region',{name:t.storage,exact:true})).toContainText(t.quota);
  await page.getByRole('tab',{name:t.tabs[3],exact:true}).click();
  await expect(page.getByRole('list',{name:t.timeline,exact:true})).toContainText('Synthetic discipline alpha');
  await page.getByRole('tab',{name:t.tabs[4],exact:true}).click();
  const sessions=page.getByRole('list',{name:t.sessions,exact:true});
  await expect(sessions.locator('li')).toHaveCount(3);
  await expect(sessions).toContainText(t.unknownTime);
  await page.getByRole('tab',{name:t.tabs[5],exact:true}).click();
  await expect(page.locator('table tbody tr')).toHaveCount(65);
  await expect(page.locator('table')).toContainText('Synthetic parity event');
  await page.getByRole('tab',{name:t.tabs[6],exact:true}).click();
  const identity=page.getByTestId('player-identity');
  await expect(identity).toContainText(t.notMember);
  await expect(identity).not.toContainText('Kein Mitglied');
  await expect(identity.getByText('Former_Raven',{exact:true})).toBeVisible();
  await expectNoHorizontalPageOverflow(page);
  expect(errors).toEqual([]);
 });
 test(`${language}: shared account and soldier actions open fully localized editors`,async({page})=>{
  await open(page,language);
  await expect(page.getByTestId('player-overview').getByText('Synthetic note alpha',{exact:true})).toBeVisible();
  await menu(page,t.actions,t.accountMenu);
  let dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:t.accountTitle,exact:true})).toBeVisible();
  await expect(dialog.getByRole('textbox',{name:t.accountName,exact:true})).toHaveValue('FLN_Raven');
  await expect(dialog.getByRole('textbox',{name:t.discord,exact:true})).toHaveValue('123456789012345678');
  await expect(dialog.getByRole('combobox',{name:t.language,exact:true})).toHaveValue(t.languageName);
  await expect(dialog.getByRole('button',{name:t.openOptions,exact:true})).toHaveCount(2);
  if(language==='fr')await expect(dialog.getByRole('button',{name:/^(Open|Close|Clear)$/})).toHaveCount(0);
  await dialogClose(page,t.cancel);
  await menu(page,t.actions,t.soldierMenu);
  dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:t.soldierTitle,exact:true})).toBeVisible();
  await expect(dialog.getByRole('textbox',{name:t.soldierName,exact:true})).toBeDisabled();
  await expect(dialog.getByRole('textbox',{name:/EOS/})).toBeEditable();
  if(language==='fr')await expect(dialog).not.toContainText(/Fill in the missing|This field already|Player Name/);
  await dialogClose(page,t.cancel);
 });
 test(`${language}: moderation filters, counters and author labels remain localized`,async({page})=>{
  await open(page,language,'/activity');
  const timeline=page.getByRole('list',{name:t.timeline,exact:true});
  await expect(timeline).toContainText('Synthetic discipline alpha');
  await page.getByRole('combobox',{name:new RegExp('^'+t.source)}).click();
  await page.getByRole('option',{name:t.actionSource,exact:true}).click();
  await page.getByRole('textbox',{name:t.author,exact:true}).fill('Admin Alpha');
  await expect(timeline).toContainText('Synthetic discipline alpha');
  await expect(timeline).not.toContainText('Synthetic discipline beta');
  await expect(timeline.getByText(t.authorLine,{exact:true})).toBeVisible();
  await expect(page.getByRole('status').filter({hasText:t.counter})).toBeVisible();
  await page.getByRole('textbox',{name:t.search,exact:true}).fill('unmatched synthetic phrase');
  await expect(page.getByRole('heading',{name:t.emptyEntries,exact:true})).toBeVisible();
  await page.getByRole('button',{name:t.reset,exact:true}).click();
  await expect(timeline).toContainText('Synthetic discipline beta');
 });
 test(`${language}: evidence filter chips, dates, quota and empty results use the selected locale`,async({page})=>{
  await open(page,language,'/evidence');
  const collection=page.getByTestId('evidence-collection');
  await expect(collection).toContainText(originalFile);
  const author='Frontline Admin';
  await collection.getByRole('button',{name:t.moreFilters,exact:true}).click();
  await collection.getByRole('textbox',{name:t.submittedBy,exact:true}).fill(author);
  await collection.getByLabel(t.from,{exact:true}).fill('2020-01-02');
  await collection.getByLabel(t.until,{exact:true}).fill('2040-03-04');
  await expect(collection.getByText(`${t.authorChip} ${author}`,{exact:true})).toBeVisible();
  await expect(collection.getByText(t.fromChip,{exact:true})).toBeVisible();
  await expect(collection.getByText(t.untilChip,{exact:true})).toBeVisible();
  await expect(collection.getByRole('status')).toContainText(t.evidenceCounter);
  await collection.getByRole('textbox',{name:t.evidenceSearch,exact:true}).fill('no matching evidence anywhere');
  await expect(collection.getByRole('heading',{name:t.emptyEvidence,exact:true})).toBeVisible();
  await collection.getByRole('button',{name:t.reset,exact:true}).click();
  await expect(collection).toContainText(originalFile);
  await expect(page.getByRole('region',{name:t.storage,exact:true})).toContainText(t.quota);
 });
 test(`${language}: case dialogs localize uploads, action choices and removal without translating authored text`,async({page})=>{
  await open(page,language,'/cases');
  await expect(page.getByTestId('player-case-workspace')).toContainText(originalTitle);
  await menu(page,t.addEvidence,t.upload);
  let dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:t.uploadTitle,exact:true})).toBeVisible();
  await dialog.locator('input[type="file"]').setInputFiles({name:'synthetic-evidence.png',mimeType:'image/png',buffer:Buffer.alloc(1_500_000)});
  await expect(dialog).toContainText(t.fileSize);
  await expect(dialog.getByRole('textbox',{name:t.title,exact:true})).toHaveValue('synthetic-evidence.png');
  await dialogClose(page,t.close);
  await menu(page,t.more,t.linkAction);
  dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:t.linkActionTitle,exact:true})).toBeVisible();
  await dialog.getByRole('combobox',{name:t.actionHistory,exact:true}).click();
  const punish=page.getByRole('option').filter({hasText:'Synthetic discipline alpha'});
  await expect(punish).toContainText(t.actionLabel);
  await expect(punish).not.toContainText('PUNISH');
  await punish.click();
  await dialogClose(page,t.cancel);
  await menu(page,`${t.evidenceActions} ${originalFile}`,t.removeMenu);
  dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:t.removeTitle,exact:true})).toBeVisible();
  await expect(dialog.getByRole('textbox',{name:t.reason,exact:true})).toBeVisible();
  await dialogClose(page,t.cancel);
  await page.getByRole('button',{name:t.create,exact:true}).click();
  dialog=page.getByRole('dialog');
  await dialog.getByRole('textbox',{name:t.title,exact:true}).fill('Offen');
  await dialog.getByRole('textbox',{name:t.description,exact:true}).fill('Nicht aufgezeichnet');
  await expect(dialog.getByRole('combobox',{name:new RegExp('^'+t.category)})).toBeVisible();
  await dialog.getByRole('button',{name:t.save,exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('player-case-workspace').getByRole('heading',{name:'Offen',exact:true})).toBeVisible();
  await expect(page.getByTestId('player-case-workspace').getByText('Nicht aufgezeichnet',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:t.note,exact:true}).click();
  await page.getByRole('dialog').getByRole('textbox',{name:t.noteField,exact:true}).fill('Speichern');
  await page.getByRole('dialog').getByRole('button',{name:t.save,exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Speichern',{exact:true})).toBeVisible();
  await page.getByRole('tab',{name:t.tabs[2],exact:true}).click();
  await expect(page.getByTestId('evidence-collection')).toContainText(originalTitle);
 });
 test(`${language}: API conflicts and unknown failures are localized and retain unsaved form input`,async({page})=>{
  await open(page,language,'/cases');
  await expect(page.getByTestId('player-case-workspace')).toContainText(originalTitle);
  await page.evaluate(()=>{
   const originalFetch=window.fetch;let attempts=0;
   window.fetch=async(input,init)=>{
    const url=typeof input==='string'?input:input.url;
    if(/\/player-evidence\/v1\/cases\/[^/?]+$/.test(url)&&init?.method==='POST'){
     return new Response(JSON.stringify({error:++attempts===1?'The case changed. Refresh before saving.':'Unrecognized technical server message'}),{status:attempts===1?409:500,headers:{'Content-Type':'application/json'}});
    }
    return originalFetch(input,init);
   };
  });
  await menu(page,t.more,t.edit);
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('textbox',{name:t.title,exact:true}).fill('Keep my unchanged text');
  await dialog.getByRole('button',{name:t.save,exact:true}).click();
  await expect(dialog.getByRole('alert')).toHaveText(t.conflict);
  await expect(dialog.getByRole('textbox',{name:t.title,exact:true})).toHaveValue('Keep my unchanged text');
  await dialog.getByRole('button',{name:t.save,exact:true}).click();
  await expect(dialog.getByRole('alert')).toHaveText(t.failure);
  await expect(dialog).not.toContainText('Unrecognized technical');
  await dialogClose(page,t.cancel);
 });
 test(`${language}: read-only and empty records keep localized information without edit controls`,async({page})=>{
  await open(page,language,'/cases',{demo_player_evidence:'read',demo_role:'viewer'});
  await expect(page.getByTestId('player-case-workspace')).toContainText(originalTitle);
  await expect(page.getByRole('button',{name:t.create,exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:t.addEvidence,exact:true})).toHaveCount(0);
  await page.getByRole('tab',{name:t.tabs[6],exact:true}).click();
  await expect(page.getByRole('combobox',{name:t.language,exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:t.changeLanguage,exact:true})).toHaveCount(0);
  await open(page,language,'/cases',{},'76561198000000999');
  await expect(page.getByRole('heading',{name:t.emptyCases,exact:true})).toBeVisible();
  await page.getByRole('tab',{name:t.tabs[2],exact:true}).click();
  await expect(page.getByRole('heading',{name:t.noEvidence,exact:true})).toBeVisible();
 });
}

test('switching German to French and English updates filtered history without reload or losing the filter',async({page})=>{
 await open(page,'de','/activity');
 await expect(page.getByRole('list',{name:'Chronologischer Moderationsverlauf',exact:true})).toContainText('Synthetic discipline alpha');
 await page.getByRole('combobox',{name:/^Quelle/}).click();
 await page.getByRole('option',{name:'Maßnahmen',exact:true}).click();
 await page.getByRole('textbox',{name:'Autor',exact:true}).fill('Admin Alpha');
 const documentMarker=await page.evaluate(()=>window.__localeDocumentMarker=crypto.randomUUID());
 for(const [language,name] of [['fr','Français'],['en','English'],['fr','Français']]){
  const t=locales[language];await switchLanguage(page,name,language);
  await expect(page.getByRole('textbox',{name:t.author,exact:true})).toHaveValue('Admin Alpha');
  const timeline=page.getByRole('list',{name:t.timeline,exact:true});
  await expect(timeline).toContainText('Synthetic discipline alpha');
  await expect(timeline.getByText(t.authorLine,{exact:true})).toBeVisible();
  await expect(page.getByRole('status').filter({hasText:t.counter})).toBeVisible();
  await expect(timeline).not.toContainText('Von Admin Alpha');
 }
 expect(await page.evaluate(()=>window.__localeDocumentMarker)).toBe(documentMarker);
});
test('French evidence filters and player identity fit a narrow screen',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await open(page,'fr','/evidence');
 await expect(page.getByTestId('evidence-collection')).toContainText(originalFile);
 await page.getByRole('button',{name:locales.fr.moreFilters,exact:true}).click();
 await expectNoHorizontalPageOverflow(page);
  await page.getByRole('dialog').getByRole('button',{name:'Terminé',exact:true}).click();
  await page.getByRole('button',{name:/^Sections de la fiche du joueur ·/}).click();
  await page.getByRole('dialog').getByRole('button',{name:locales.fr.tabs[6],exact:true}).click();
  await page.getByTestId('player-identity').getByRole('button',{name:'Compte',exact:true}).click();
  await expect(page.getByTestId('player-identity')).toContainText(locales.fr.notMember);
 await expectNoHorizontalPageOverflow(page);
});

// The modal traps focus, so invoke the existing language control's handler to
// exercise an external locale change without dismissing or resubmitting it.
async function switchWhileDialogOpen(page,name,language){
 await page.getByRole('button',{name:/^(Langue|Language)$/,includeHidden:true}).evaluate(button=>button.click());
 await page.getByRole('menuitem',{name,exact:true}).click();
 await expect(page.locator('html')).toHaveAttribute('lang',language);
}
test('French account validates Discord input before sending a request',async({page})=>{
 await open(page,'fr');
 await expect(page.getByTestId('player-overview')).toContainText('Synthetic note alpha');
 await menu(page,locales.fr.actions,locales.fr.accountMenu);
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('textbox',{name:'ID Discord',exact:true}).fill('not-a-number');
 const sent=[];page.on('request',request=>{if(request.method()==='POST')sent.push(request.url());});
 await dialog.getByRole('button',{name:'Mettre à jour',exact:true}).click();
 await expect(dialog.getByText('L’identifiant Discord doit être un nombre valide.',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('textbox',{name:'ID Discord',exact:true})).toHaveAttribute('aria-invalid','true');
 expect(sent).toEqual([]);
 await dialogClose(page,'Annuler');
});
test('French player flag picker search and VIP preview use the selected language',async({page})=>{
 await open(page,'fr');
 await expect(page.getByTestId('player-overview')).toContainText('Synthetic note alpha');
 await menu(page,locales.fr.actions,'Ajouter un indicateur');
 let dialog=page.getByRole('dialog');
 await dialog.getByPlaceholder('Rechercher',{exact:true}).fill('thisemojidoesnotexistatall');
 await expect(dialog.getByText('Cet emoji ne peut être trouvé',{exact:true})).toBeVisible();
 await expect(dialog.getByText('Oh non!',{exact:true})).toBeVisible();
 await dialogClose(page,'Annuler');
 await menu(page,locales.fr.actions,'Ajouter un VIP');
 dialog=page.getByRole('dialog');
 await expect(dialog.getByRole('textbox',{name:'Description (prévisualisation)',exact:true})).toHaveValue('<Joueur>');
 await dialogClose(page,'Annuler');
});
test('a visible failed case request changes locale without retry or loss of draft text',async({page})=>{
 await open(page,'fr','/cases');
 await expect(page.getByTestId('player-case-workspace')).toContainText(originalTitle);
 await page.evaluate(()=>{
  const originalFetch=window.fetch;window.__localeCasePosts=0;
  window.fetch=async(input,init)=>{
   const url=typeof input==='string'?input:input.url;
   if(/\/player-evidence\/v1\/cases\/[^/?]+$/.test(url)&&init?.method==='POST'){
    window.__localeCasePosts++;
    return new Response(JSON.stringify({error:'The case changed. Refresh before saving.'}),{status:409,headers:{'Content-Type':'application/json'}});
   }
   return originalFetch(input,init);
  };
 });
 await menu(page,locales.fr.more,locales.fr.edit);
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('textbox',{name:'Titre',exact:true}).fill('Do not translate this draft');
 await dialog.getByRole('button',{name:'Enregistrer',exact:true}).click();
 await expect(dialog.getByRole('alert')).toHaveText(locales.fr.conflict);
 const documentMarker=await page.evaluate(()=>window.__localeDocumentMarker=crypto.randomUUID());
 await switchWhileDialogOpen(page,'English','en');
 await expect(dialog.getByRole('alert')).toHaveText(locales.en.conflict);
 await expect(dialog.getByRole('textbox',{name:'Title',exact:true})).toHaveValue('Do not translate this draft');
 expect(await page.evaluate(()=>window.__localeCasePosts)).toBe(1);
 expect(await page.evaluate(()=>window.__localeDocumentMarker)).toBe(documentMarker);
 await dialogClose(page,'Cancel');
});
for(const language of ['en','fr']){
 test(`${language}: log event filters display translated labels and retain canonical query values`,async({page})=>{
  await open(page,language,'/logs');
  const kill=language==='fr'?'Élimination':'Kill';
  const chat=language==='fr'?'Discussion d’équipe':'Team chat';
  await expect(page.getByRole('cell',{name:chat}).first()).toBeVisible();
  await expect(page.getByRole('cell',{name:kill}).first()).toBeVisible();
  const action=page.getByRole('combobox',{name:'Action',exact:true});
  await action.fill(kill);
  await page.getByRole('option',{name:new RegExp(kill)}).click();
  await expect(action).toHaveValue(kill);
  await page.getByRole('button',{name:language==='fr'?'Rechercher':'Search',exact:true}).click();
  await expect(page).toHaveURL(/[?&]action=KILL(?:&|$)/);
  await expect(page.locator('table tbody tr')).toHaveCount(32);
  await expect(page.locator('table')).toContainText('Synthetic parity event');
  await expect(page.getByRole('cell',{name:chat})).toHaveCount(0);
 });
}
test('a rejected upload changes its error and file size locale without retrying',async({page})=>{
 await open(page,'fr','/cases');
 await expect(page.getByTestId('player-case-workspace')).toContainText(originalTitle);
 await page.evaluate(()=>{
  const originalFetch=window.fetch;window.__localeUploadPosts=0;
  window.fetch=async(input,init)=>{
   const url=typeof input==='string'?input:input.url;
   if(/\/player-evidence\/v1\/cases\/[^/]+\/evidence$/.test(url)&&init?.method==='POST'){
    window.__localeUploadPosts++;
    return new Response(JSON.stringify({error:'Das Speicherkontingent ist ausgeschöpft.'}),{status:413,headers:{'Content-Type':'application/json'}});
   }
   return originalFetch(input,init);
  };
 });
 await menu(page,locales.fr.addEvidence,locales.fr.upload);
 const dialog=page.getByRole('dialog');
 await dialog.locator('input[type="file"]').setInputFiles({name:'keep-filename.png',mimeType:'image/png',buffer:Buffer.alloc(1_500_000)});
 await dialog.getByRole('textbox',{name:'Description',exact:true}).fill('Keep my uploaded description');
 await dialog.getByRole('button',{name:'Conserver la preuve',exact:true}).click();
 await expect(dialog.getByRole('alert')).toHaveText('Le quota de stockage est épuisé.');
 await expect(dialog).toContainText('1,5 Mo');
 await switchWhileDialogOpen(page,'English','en');
 await expect(dialog.getByRole('alert')).toHaveText('The storage allowance is exhausted.');
 await expect(dialog).toContainText('1.5 MB');
 await expect(dialog.getByRole('textbox',{name:'Title',exact:true})).toHaveValue('keep-filename.png');
 await expect(dialog.getByRole('textbox',{name:'Description',exact:true})).toHaveValue('Keep my uploaded description');
 expect(await page.evaluate(()=>window.__localeUploadPosts)).toBe(1);
 await dialogClose(page,'Close');
});
test('French event search accepts accents and canonical custom codes without changing their meaning',async({page})=>{
 await open(page,'fr','/logs');
 const action=page.getByRole('combobox',{name:'Action',exact:true});
 await action.fill('equipe');
 await expect(page.getByRole('option',{name:/Discussion d’équipe$/})).toBeVisible();
 await page.getByRole('option',{name:/Discussion d’équipe$/}).click();
 await expect(action).toHaveValue('Discussion d’équipe');
 await page.getByRole('button',{name:'Rechercher',exact:true}).click();
 await expect(page).toHaveURL(/[?&]action=CHAT%5BTeam%5D(?:&|$)/);
 await expect(page.locator('table tbody tr')).toHaveCount(33);
 // A prefix of the selected option must also remain a free-form protocol value.
 await action.fill('CHAT[');
 await action.press('Enter');
 await expect(action).toHaveValue('CHAT[');
 await page.getByRole('button',{name:'Rechercher',exact:true}).click();
 await expect(page).toHaveURL(/[?&]action=CHAT%5B(?:&|$)/);
 await expect(page.locator('table tbody tr')).toHaveCount(33);
 // Unknown protocol codes are accepted as free-form filters, even with no matches.
 await action.fill('CUSTOM_EVENT');
 await action.press('Enter');
 await expect(action).toHaveValue('CUSTOM_EVENT');
 await page.getByRole('button',{name:'Rechercher',exact:true}).click();
 await expect(page).toHaveURL(/[?&]action=CUSTOM_EVENT(?:&|$)/);
 await expect(page.locator('table tbody tr')).toHaveCount(0);
});
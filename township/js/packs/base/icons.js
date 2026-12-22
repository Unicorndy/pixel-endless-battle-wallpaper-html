// Pixel icons, 12 x 12, one letter a pixel. The same art is used three ways: buttons in the interface, badges over buildings, and
// carved in 3D on the shop signs. Letters: see PALETTE. "." is empty.

export const PALETTE = {
  k: "#1b1426", w: "#fff8e7", s: "#c9d3e0", g: "#7d8aa3", y: "#ffd34d", o: "#e8912d", r: "#e2474b", d: "#8f2340", b: "#4aa3e8", n: "#2d5fa8",
  t: "#4fd1a5", e: "#3f9d4f", l: "#9be05a", p: "#a35fd6", v: "#5b3a9e", m: "#a5683a", c: "#6b3f28", f: "#f2b98a", i: "#f58fb5",
};
const icon = (art) => ({ art: art.trim().split(/\s+/) });

export const icons = {
  save: icon(`
    ............ .kkkkkkkkkk. .kbkwwwwkbk. .kbkwwnwkbk. .kbkwwnwkbk. .kbkwwwwkbk.
    .kbbkkkkbbk. .kbbbbbbbbk. .kbkkkkkkbk. .kbkssssskk. .kbksssssbk. .kkkkkkkkkk.`),
  gold: icon(`
    ...kkkkkk... ..kyyyyyyk.. .kyywwyyyok. kyywyyyyyyok kyywyookyyok kyyyyoykyyok
    kyyyyoykyyok kyyyyookyyok kyyyyyyyyyok .kyyyyyyook. ..koooooook. ...kkkkkk...`),
  timber: icon(`
    ............ ............ ....kkkkkk.. ...kmmmmmkk. ..kkkkkkkoyk .kmmmmmkokyk
    kkkkkkkoykk. koyomccmkyk. kykykmmckk.. koyokkkkk... .kkkk....... ............`),
  ore: icon(`
    ............ ....kkkk.... ...kssgkk... ..kswsggsk.. ..ksssgkssk. .kgssgkgssgk
    .kggkkbggggk kgbgkbwbkggk kgggggbkgggk .kgggkggggk. ..kkkkkkkk.. ............`),
  herbs: icon(`
    ............ .....kk..... ....kllk.kk. .kk.kllkkllk kllkkekkllk. klllkekllk..
    .klekeekk... ..kkeek..... ....kek..... ...krrdk.... ...kddk..... ....kk......`),
  essence: icon(`
    .....kk..... ....kwpk.... ....kppk.... ...kwppvk... ...kpppvk... ..kwpppvvk..
    ..kppppvvk.. ..kppppvvk.. ...kpppvk... ...kppvvk... ....kpvk.... .....kk.....`),
  people: icon(`
    ............ ....kkkk.... ...kcccck... ..kcffffck.. ..kfkffkfk.. ..kffffffk..
    ...kffffk... ..kkbbbbkk.. .kbbbbbbbbk. .kfbbbbbbfk. .kkbbbbbbkk. ...kkkkkk...`),
  adventurer: icon(`
    .....kk..... ...kkrrkk... ..kssrrssk.. .ksswsssssk. .kssssssssk. .kskkkkkksk.
    .kskwkkwksk. .kskkkkkksk. .kssskkssgk. ..ksskksgk.. ...kskkgk... ....k..k....`),
  star: icon(`
    .....kk..... ....kyyk.... ....kyyk.... .kkkywyykkk. kyyyywyyyyok .kyyywyyyok.
    ..kyyyyyok.. ..kyyyyyok.. .kyyyokyyok. .kyook.kook. .kkk....kkk. ............`),
  sword: icon(`
    .........kkk ........kswk .......kswsk ......kswsk. .....kswsk.. .k..kswsk...
    kyk.kssk.... .kykksk..... ..kyyk...... .kmkkyk..... kmk..kyk.... kk....k.....`),
  bow: icon(`
    ...kkkk..... ..kmmmmkk... ...kkkwkmk.. ......wkkmk. .kk...w.kmk. ksskkkwkkkmk
    ksssssswsyrk .kk...w.kmkk ......wkkmk. ...kkkwkmk.. ..kmmmmkk... ...kkkk.....`),
  shield: icon(`
    .kkkkkkkkkk. .kswwwwssgk. .kswrrrrsgk. .kswrrrrsgk. .kswyyyysgk. .kswyyyysgk.
    .kswrrrrsgk. .kswrrrrsgk. ..kswrrsgk.. ...kswsgk... ....kssk.... .....kk.....`),
  potion: icon(`
    ....kkkk.... ....kmmk.... ....kwsk.... ....kwsk.... ...kkwskk... ..kwrrrrsk..
    .kwrrirrrsk. .krriirrrdk. .krrirrrrdk. .kdrrrrrddk. ..kddddddk.. ...kkkkkk...`),
  ring: icon(`
    ....kkkk.... ...kwbbnk... ...kbbnnk... ...kkbnkk... ..kyykkyyk.. .kyyk..kyyk.
    .kywk..kyok. .kyyk..kyok. .kyyk..kyok. ..kyykkyok.. ...kyyyok... ....kkkk....`),
  bed: icon(`
    ............ kk.......... kmk......... kmk......... kmkkkkkkkkk. kmkwwkrrrrrk
    kmkwwkriirrk kmmmkkrrrrrk kmmmmmmmmmmk kmkkkkkkkkmk kmk......kmk .k........k.`),
  mug: icon(`
    ............ ..kkwkwwkk.. .kwwwwwwwwk. .kwwwwwwwwk. .kkwkwwkkkkk .kyokyyokkmk
    .kyokyyok.kk .kyokyyok.kk .kyokyyokkmk .kyokyyokkk. .kooooook... ..kkkkkk....`),
  cross: icon(`
    ....kkkk.... ....kwwk.... ....kwyk.... .kkkkwykkkk. .kwwwwwwwyk. .kwyyyyyyyk.
    .kkkkwykkkk. ....kwyk.... ....kwyk.... ....kwyk.... ....kyyk.... ....kkkk....`),
  hammer: icon(`
    ....kkkkkk.. ...kswsssgk. ..kswssssggk ..kssssssggk ...kkkmkkkk. ....kmck....
    ....kmck.... ....kmck.... ....kmck.... ....kmck.... ....kmck.... ....kkkk....`),
  scroll: icon(`
    ..kkkkkkkk.. .kfwwwwwwfk. .kkfwwwwfkk. ..kwkkkkwk.. ..kwwwwwwk.. ..kwkkkkwk..
    ..kwwwwwwk.. ..kwkkkwwk.. ..kwwwrrwk.. .kkfwwrrfkk. .kfwwwwwwfk. ..kkkkkkkk..`),
  bag: icon(`
    ....kkkk.... ...kmkkmk... ....kmmk.... ...kyyyyk... ..kmmmmmmk.. .kmwmyymmck.
    .kmmyyyymck. kmmmyymmmcck kmmmmyymmcck kmmyyyymmcck .kccccccccck ..kkkkkkkkk.`),
  house: icon(`
    .....kk..... ....krrk.... ...krrrrk... ..krrirrdk.. .krrirrrrdk. krrrrrrrrrdk
    kkwwwwwwwwkk .kwbbwwmmwk. .kwbbwwmmwk. .kwwwwwmcwk. .kwwwwwmcwk. .kkkkkkkkkk.`),
  hall: icon(`
    .....kk..... ....kyrrk... ....kyrk.... ....kkkk.... ...kssssk... .k.kssssk.k.
    ksksssssskgk ksssskkssssk kskssssssksk ksssskcsssgk kssskmmcssgk kkkkkkkkkkkk`),
  tree: icon(`
    ....kkkk.... ..kkllllkk.. .klllelllek. .klllllleekk kllelllleeek kllllelleeek
    .kleleeeeek. ..kkeeeekk.. ....kmck.... ....kmck.... ...kmmcck... ...kkkkkk...`),
  road: icon(`
    ............ .....kkkk... ....kssgk... ...ksgkkgk.. ..kssgksgk.. ..kkkkssggk.
    .kssgksggkk. kssggkkkkk.. ksggksssgk.. kkkkssggk... ...kkkkk.... ............`),
  gear: icon(`
    ....kkkk.... .kk.kssk.kk. ksskkssksgk. .ksssssssgk. ..kskkkksgk. kkssk..kssgk
    kkssk..ksggk ..kskkkksgk. .kssssssggk. ksgkksgkkgk. .kk.kggk.kk. ....kkkk....`),
  skull: icon(`
    ...kkkkkk... ..kwwwwwwk.. .kwwwwwwwsk. .kwkkwwkksk. .kwkkwwkksk. .kwwwkkwwsk.
    ..kwwwwwsk.. ...kwkwkk... ...kwkwkk... ...kssssk... ....kkkk.... ............`),
  flame: icon(`
    .....k...... ....krk..... ....krrk.... ...krrrk.k.. ..krrorrkrk. .krrooorrrk.
    .krroyoorrk. krroyyyoorrk krroywyoordk .kroywwyodk. ..kkoyyokk.. ....kkkk....`),
  snow: icon(`
    .....kk..... ..k.kwwk.k.. .kbkkbbkkbk. ..kbkbbkbk.. .kkkbbbbkkk. kwbbbwwbbbwk
    kwbbbwwbbbwk .kkkbbbbkkk. ..kbkbbkbk.. .kbkkbbkkbk. ..k.kwwk.k.. .....kk.....`),
  bolt: icon(`
    ......kkkkk. .....kyywyk. ....kyywyk.. ...kyywyk... ..kyywykkkk. .kyyyyyyyyk.
    .kkkkyywyk.. ...kyywyk... ...kyyyk.... ..kyyyk..... ..kyyk...... ..kkk.......`),
  heart: icon(`
    ............ ..kkk..kkk.. .krrrkkrrdk. krwirrrrrrdk kriirrrrrrdk krrrrrrrrrdk
    .krrrrrrrdk. ..krrrrrdk.. ...krrrdk... ....krdk.... .....kk..... ............`),
  smile: icon(`
    ...kkkkkk... ..kyyyyyyk.. .kyyyyyyyyk. kyyykyykyyok kyyykyykyyok kyyyyyyyyyok
    kykyyyyyykok kyykkkkkkyok .kyywwwwyok. ..kyoooook.. ...kkkkkk... ............`),
  frown: icon(`
    ...kkkkkk... ..kbbbbbbk.. .kbbbbbbbbk. kbbkbbbbkbnk kbbbkbbkbbnk kbbbbbbbbbnk
    kbbbkkkkbbnk kbbkbbbbkbnk .kbbbbbbbnk. ..kbnnnnnk.. ...kkkkkk... ............`),
  crown: icon(`
    ............ .k...kk...k. kyk.kyyk.kyk kyykkyykkyyk kywyyyyyyyok kyyyyywyyyok
    kyyyyyyyyyok kyryyyryybok kyyyyyyyyyok kooooooooook .kkkkkkkkkk. ............`),
  move: icon(`
    .....kk..... ....kyyk.... ...kyyyyk... .k..kyyk..k. kykkkyykkkyk kyyyyyyyyyyk
    kyyyyyyyyyyk kykkkyykkkyk .k..kyyk..k. ...kyyyyk... ....kyyk.... .....kk.....`),
  boots: icon(`
    ............ .kkkk..kkkk. .kmmk..kmmk. .kmmk..kmmk. .kmck..kmck. .kmck..kmck.
    .kmmkk.kmmkk .kmmmkkkmmmk .kmmmmkkmmmm .kccckkkcccc .kkkkk.kkkkk ............`),
  flag: icon(`
    .kk......... .kmkkkk..... .kmrrrrkkk.. .kmrwrrrrrk. .kmrrwrrrdk. .kmrrrrrdk..
    .kmrrrrrrdk. .kmkkkdddk.. .kmk..kkk... .kmk........ .kmk........ .kkk........`),
  cave: icon(`
    ............ ....kkkkk... ...kggsggk.. ..kggsgsggk. .kggkkkkkggk .kgkkvvkkkgk
    kggkvkkvkkgk kgkkvkkvkkgk kgkvkkkkvkgk kgkvkkkkvkgk kkkkkkkkkkkk ............`),
  tower: icon(`
    .k.kk.kk.k.. ksksskssksk. ksssssssgk.. .ksssssgk... ..kskksgk... ..kskksgk...
    ..kssssgk... ..kssssgk... ..kskksgk... ..kskksgk... .kssssssgk.. .kkkkkkkkk..`),
  wand: icon(`
    ........k... ...k...kyk.. ..kyk.kywyk. ...k...kyk.. ......kmkk.. .....kmck..k
    ....kmck..kp ...kmck....k ..kmck...... .kmck....... kmck........ kkk.........`),
  bell: icon(`
    .....kk..... ....kyyk.... ...kywyok... ..kywyyyok.. ..kywyyyok.. ..kyyyyyok..
    .kyyyyyyyok. .kyyyyyyyok. kyyyyyyyyyok kkkkkkkkkkkk ....kook.... .....kk.....`),
  book: icon(`
    ............ .kkkkkkkkkk. knnkwwwwwwsk kbnkwkkkkwsk kbnkwwwwwwsk kbnkwkkkkwsk
    kbnkwwwwwwsk kbnkwkkkwwsk kbnkwwwwwwsk kbnkkkkkkkkk .kbbbbbbbnk. ..kkkkkkkk..`),
  coins: icon(`
    ............ ......kkkk.. .....kyywyk. .....kyyyok. .kkkkkkkkkk. kyywykyywyk.
    kyyyokyyyok. kkkkkkkkkkkk kyywykyywykk kyyyokyyyokk .kkkk.kkkk.. ............`),
  gem: icon(`
    ............ ............ ..kkkkkkkk.. .kwbbwbbbnk. kwbbwwbbbnnk kkkkkkkkkkkk
    .kbbwbbbnnk. ..kbbwbnnk.. ...kbbbnk... ....kbnk.... .....kk..... ............`),
  mask: icon(`
    ............ ............ .kk......kk. kppkkkkkkppk kpppppppppvk kpwkkppkkwvk
    kpkkkppkkkvk .kpppppppvk. ..kppkkpvk.. ...kpppvk... ....kkkk.... ............`),
  play: icon(`
    ............ ...kk....... ...kwkk..... ...kwwwkk... ...kwwwwwkk. ...kwwwwwwwk
    ...kwwwwwwwk ...kwwwwwkk. ...kwwwkk... ...kwkk..... ...kk....... ............`),
  pause: icon(`
    ............ ..kkkk.kkkk. ..kwwk.kwwk. ..kwwk.kwwk. ..kwwk.kwwk. ..kwwk.kwwk.
    ..kwwk.kwwk. ..kwwk.kwwk. ..kwwk.kwwk. ..kwwk.kwwk. ..kkkk.kkkk. ............`),
  eye: icon(`
    ............ ............ ...kkkkkk... ..kwwwwwwk.. .kwwbbbbwwk. kwwbnkkbbwwk
    kwwbnkkbbwwk .kwwbbbbwwk. ..kwwwwwwk.. ...kkkkkk... ............ ............`),
  close: icon(`
    ............ .kk......kk. kwwk....kwwk .kwwk..kwwk. ..kwwkkwwk.. ...kwwwwk...
    ...kwwwwk... ..kwwkkwwk.. .kwwk..kwwk. kwwk....kwwk .kk......kk. ............`),
  music: icon(`
    ............ ....kkkkkkk. ....kwwwwwk. ....kwkkkwk. ....kwk.kwk. ....kwk.kwk.
    ....kwk.kwk. .kkkwkkkkwk. kwwwwkwwwwk. kwwwkkwwwk.. .kkk..kkk... ............`),
  sun: icon(`
    .....kk..... .k..kyyk..k. kyk.kkkk.kyk .kkkyyyykkk. ..kyywyyyk.. kkkywyyyykkk
    kykyyyyyykyk kkkyyyyyokkk ..kyyyyyok.. .kkkyyokkkk. kyk.kkkk.kyk .k..kyyk..k.`),
  rain: icon(`
    ............ ...kkkk..... ..ksssskkk.. .kswssssssk. kssssssssssk kgssssssssgk
    .kkkkkkkkkk. ..kb..kb..k. ..bk.kb..kb. .kb..bk..bk. .bk.kb..kb.. ............`),
  cloud: icon(`
    ............ ............ ....kkkk.... ...kwwwwkk.. .kkwwwwwwwk. kwwwwwwwwwwk
    kwwwwwwwwwsk kswwwwwwwssk .ksssssssssk ..kkkkkkkkk. ............ ............`),
  moon: icon(`
    ....kkkk.... ..kkyyyk.... .kyyyyk..... .kywyk...... kyyyk....... kyyyk.......
    kyyyk....k.. kyyyyk..kyk. .kyyyykkyyk. .kyyyyyyyok. ..kkooookk.. ....kkkk....`),
  plus: icon(`
    ............ ....kkkk.... ....kwwk.... ....kwwk.... .kkkkwwkkkk. .kwwwwwwwwk.
    .kwwwwwwwwk. .kkkkwwkkkk. ....kwwk.... ....kwwk.... ....kkkk.... ............`),
  up: icon(`
    .....kk..... ....kllk.... ...kllllk... ..kllllllk.. .klllllllek. kkkkllllkkkk
    ...kllllk... ...kllllk... ...kllllk... ...kllllk... ...kkkkkk... ............`),
  trash: icon(`
    ....kkkk.... .kkkkkkkkkk. .kssssssssk. .kkkkkkkkkk. ..kgsgsgsk.. ..kgsgsgsk..
    ..kgsgsgsk.. ..kgsgsgsk.. ..kgsgsgsk.. ..kgsgsgsk.. ..kkkkkkkk.. ............`),
  minus: icon(`
    ............ ............ ............ ............ .kkkkkkkkkk. .kwwwwwwwwk.
    .kwwwwwwwwk. .kkkkkkkkkk. ............ ............ ............ ............`),
  turn: icon(`
    ............ ...kkkkkk.kk ..kwwwwwwkwk .kwwkkkkwwwk .kwk....kwwk .kwk...kwwwk
    .kwk...kkkkk .kwwk....kk. ..kwwkkkkwk. ...kwwwwwk.. ....kkkkk... ............`),
  wheat: icon(`
    .....kk..... ....kyyk.... ..kkkyykkk.. .kyykyykyyk. ..kyyyyyyk.. .kykkyykkyk.
    .kyykyykyyk. ..kyyyyyyk.. ...kkyykk... ....kook.... ....kook.... .....kk.....`),
  quest: icon(`
    ............ ....kkkk.... ....kyyk.... ....kyyk.... ....kyyk.... ....kyyk....
    ....kyok.... .....kk..... ....kkkk.... ....kyok.... ....kkkk.... ............`),
  chest: icon(`
    ............ ..kkkkkkkk.. .kmmmmmmmmk. kmomommomomk kmommmmmmomk kkkkkyykkkkk
    kyyyykkyyyyk kkkkkyykkkkk kmommmmmmomk kmommmmmmomk kccccccccck. .kkkkkkkkk..`),
  spikes: icon(`
    ............ ..k....k.... .kwk..kwk... .ksk..ksk..k .ksk..kskkwk kwsgkkwsgksk
    kssgkkssgksk kssgkkssgssk kkkkkkkkkkkk kgsgggsgggsk kggggggggggk kkkkkkkkkkkk`),
  shrine: icon(`
    .....kk..... ....kyyk.... ...kyywyk... ...kyyyok... ....kook.... ..kkkkkkkk..
    ..ksssssgk.. ...kssgk.... ...kssgk.... ...kssgk.... ..ksssssgk.. .kkkkkkkkkk.`),
  trophy: icon(`
    ............ ..kkkkkkkk.. .kkywyyyokk. kykywyyyokyk kykywyyyokyk .kkkyyyokkk.
    ...kyyyok... ....kyok.... ....kyok.... ...kyyyok... ..kmmmmmmk.. ..kkkkkkkk..`),
  museum: icon(`
    .....kk..... ...kkwwkk... .kkwwwwwwkk. kwwwwyywwwwk kkkkkkkkkkkk .kwkkwskkwk.
    .kwkkwskkwk. .kwkkwskkwk. .kwkkwskkwk. kkkkkkkkkkkk kwssssssssgk kkkkkkkkkkkk`),
  arena: icon(`
    kkk......kkk kwsk....kswk kwssk..kssgk .kwsskkssgk. ..kwssssgk.. ...kwssgk...
    ...kssssk... .kkssggsskk. kykskkkkskyk .kyyk..kyyk. kmkyk..kykmk kkk.k..k.kkk`),
  wave: icon(`
    ............ .....kkkk... ...kkbbbbk.. ..kbbwwkbbk. .kbbwkk.kbbk .kbbk...kkk.
    kbbbk....... kbbbbkkkkkkk knbbbbbbwbwk knnbbbbbbbbk .knnnnnnnnk. ..kkkkkkkk..`),
  paw: icon(`
    ............ ...kk..kk... ..kmmkkmmk.. ..kmmkkmmk.. .kkkkkkkkkk. kmmkmmmmkmmk
    kmmkmmmmkmmk .kkmmmmmmkk. ..kmmmmmmk.. ..kmmccmmk.. ...kkkkkk... ............`),
  key: icon(`
    ............ ...kkkk..... ..kyyyyk.... .kyykkyyk... .kyk..kyk... .kyykkyyk...
    ..kyyyykk... ...kkkkyyk.. .....kkyyyk. ......kyokyk .......kkkk. ............`),
};

// Every icon known, from any pack: loadContent() adds the rest. Models, map labels and buttons all look here.
const known = new Map(Object.entries(icons));
export const learnIcons = (list) => { for (const i of list) known.set(i.id, i); };
export const iconArt = (id) => known.get(id)?.art;

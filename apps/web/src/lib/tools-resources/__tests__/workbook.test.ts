/**
 * WORKBOOK-1: each free workbook (docs #427, #460, #480) is the approved one, in the right language, and registered everywhere
 * a page must be. The sizes and SHA-256 values below are the founder's lists, written here a second time on purpose: a
 * changed file, or a changed registry, fails against them.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';
import sitemap from '@/app/sitemap';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { SHIPPED_TOOLS } from '@/lib/tools';
import { generateResourceMetadata } from '../metadata';
import {
  RESOURCES,
  RESOURCE_VARIANTS,
  resourcePath,
  ONE_AMOUNT_WORKBOOK,
  SAVING_SPACE_WORKBOOK,
  WORKBOOK,
  type Resource,
  type ResourceVariant,
} from '../registry';
import { resourceHeading } from '../texts';

const ROOT = path.resolve(__dirname, '../../../../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');
const PUBLIC = path.join(ROOT, 'apps/web/public');
const texts = (l: string, ns = 'tools-resources') =>
  JSON.parse(read(`packages/i18n/translations/${l}/${ns}.json`));

type Approved = Record<SupportedLocale, Record<ResourceVariant, [number, string]>>;
/** Docs #427 §4. */
const APPROVED_W1: Approved = {
  'pt-BR': {
    digital: [512057, '0b3d96de551dea01cb65943d58dbca070bf7d1a4eb82b02d2f65b4c7fbdc6af0'],
    print: [107701, '9d90683893cff4d8c8cd4a23d1683d758e258694bfa42afd7abb206913813711'],
  },
  en: {
    digital: [573620, '219c6d8ebeba1b1b538b6bbd9462176fe5170e4c97b6c39ff7fc73350544dcbf'],
    print: [524895, 'ce9e38717cac80d825945b0628df95fe792ce5db0a677883794600804e5c3e50'],
  },
  es: {
    digital: [564143, '0a156aa23de78078dcb33b939006c3f9399dc8ec381b75393afafa872e53ef5a'],
    print: [513240, '25c2c1ee2293b78b52274474a696a4c53c796fa6a23c186410dd7e7e61d11975'],
  },
  de: {
    digital: [132975, 'da6cacf8845d211c670309f8f8ec5c28a81f9ee3171c1be8a83abb61fe18c95b'],
    print: [107360, 'c451625f833272b7143b0d214ca054c451110749894ae17ecb24181b22b4cd8e'],
  },
};
/** Docs #460 (the CH-01 registry of the challenges' shared spec). */
const APPROVED_W2: Approved = {
  en: {
    digital: [108378, '79234ae57b43e2ca5b67c4629e3c7e7a49e17330ad27e6e17bf86b417cea6b93'],
    print: [91995, '0447f209a0c459a830fef321fe7a630bc0824f959d54119eec1d0a8451705ee1'],
  },
  'pt-BR': {
    digital: [109374, '27f581cf1facb90072adafcfd83ab250c3d3db9a458c1841d1ca65e56339013b'],
    print: [92960, 'ff495daa4a03db6eb624f195cda8fd13c55b1925fd349266de095aabe171c4ff'],
  },
  es: {
    digital: [109669, '625fcca22f1fc14cc8cbecb9b0baedd588428603c22a4e5c7220870e50cca79a'],
    print: [93254, '03ec6cb5c9c583c84485e6a4fbb2430af14d0904ea44ba5d54bc4db8408e0f20'],
  },
  de: {
    digital: [109866, 'b912668b5a6f839cdc8bd458d7a6b185d6d1e7c897901e36bd4b5420aff24755'],
    print: [93329, 'de48c87ceeedb0cef6d1ee37d2e7167fde84ae58cca3148677d5a0f365bb5c25'],
  },
};
/** Docs #480: the eight files Dot validated and uploaded (#515 8256180769), generated under BAR's delegation. */
const APPROVED_W3: Approved = {
  en: {
    digital: [124405, 'b5a7f13d270bff3588e490198125072d6cb71a831b87cb9698cd8c14ff52ad6a'],
    print: [92396, '371f68bd9bbd4679b8c846b34d56a0e74e57fbc8964a64418b923eb56b1b5863'],
  },
  'pt-BR': {
    digital: [125302, '229305452d346616f581e87884db8eb060c40dc925aa0afbefe391276cb39b32'],
    print: [93356, '5a2059050629adadd65d1e8c91f4c81aa31689db5420d9eebc5a63a2dbd0c289'],
  },
  es: {
    digital: [125629, '9c5470cc0d9ba93464d8d38f7e660a2b4cc066b6a06593b3f8957435c88f24d8'],
    print: [93430, '3eb692db23eb8f156c2b3bffa07a0dbb23ba68c9a1eeb48790ea43908666b968'],
  },
  de: {
    digital: [125455, '6d867385d94098a3234241b054a3877f2c9ed1ca311c14731ed62bd61a2788e6'],
    print: [93346, '7ef8ab0bee482dd0bf63e2a42b90722b84afd6a758167f08c6f8175fd4e94ba4'],
  },
};
const APPROVED: Record<Resource['id'], Approved> = {
  'adelaide-money-workbook': APPROVED_W1,
  'where-could-this-money-come-from': APPROVED_W2,
  'one-amount-different-paths': APPROVED_W3,
  // The four challenges (docs #458, #459, #461, #462: each spec's registry; the digital editions of 01, 02 and 04
  // as approved on 2026-12-30, the Required flag cleared on their optional checkboxes: DR-2026-12-30-learn-challenge-
  // pdf-required-flag-choice-a).
  'a-little-at-a-time': {
    en: {
      digital: [116879, 'c98d6325b0d7c3a2830dc718985aec98b45090d8f897dbcdc101dcb8628dbe8b'],
      print: [84999, '02b2518f312bb66a2a6de304ebe76434cd487f0055529853a6d09790ef182f24'],
    },
    'pt-BR': {
      digital: [117744, 'b309b8d98c03406cc2972af09a898909dd8d464699699d64da4bdd10afe2dff2'],
      print: [85700, 'e85917f8c951b6ef87ab0f50758e694d6ca99d98aa3f3736fd9be4449e5e76d2'],
    },
    es: {
      digital: [118073, '791a8395b03f3274fdc12ec5a9153559379a07646458eb25a39608f5618413ae'],
      print: [85882, '15272a8720ca541d75ec7a12996249fbfaef8287b52ee4e550cabf2531a0b03a'],
    },
    de: {
      digital: [118463, '9c21f181ee003973026985e34fc433b07ecd7cd188a68cdc9fbe84ced7455329'],
      print: [85869, '5da14f8abd89e11b227d1d691ab835ff8f63f7b794f2cf151c3244373b54ea15'],
    },
  },
  'at-my-own-pace': {
    en: {
      digital: [137797, '19f891576e0261ee1cd74b76c01fd80232fdebaa7bb4fd287866ff76362082f2'],
      print: [83586, 'a77ccc56fe764a39c7cbd11cffe8cad4c29bb90a38a0235472429fd4b632cc71'],
    },
    'pt-BR': {
      digital: [139772, '59fbfe341e7849d8be3edb20dd3663204818d69f1345f74bd0aec51d07778497'],
      print: [84409, 'dfaaefbe439d1cee628cdd4427cc12a50512abf5dc10465fded21722e9af1e12'],
    },
    es: {
      digital: [138979, '7190a43e1e99b1b9386b43756857d9ce72353acc43c0e4f8fa237e0903b71e98'],
      print: [84290, '5148d427b221e6eabc393f6fab177d0db9dd2896514163bb40922cd15289a260'],
    },
    de: {
      digital: [139243, '89f60a9de5680b2e719b3643c257ef3cc1e8d13fb19dd8da1dc9e56f32946f18'],
      print: [84305, '9d3623fd6dde9616aa7883ebfe7af6de94b4094c9378aaedf3a78ac706222f02'],
    },
  },
  'a-plan-to-get-there': {
    en: {
      digital: [119551, '7e5c63d234e1f55d1a384f6a5d991567641e500d5717ea3aed3b4cecb458cea5'],
      print: [78440, 'd19841b780a5fa3ff0173180c8986a606acd3fd2eed311ae130ecf2fac4e1f49'],
    },
    'pt-BR': {
      digital: [120390, '99c61f81f797a2958ab2269783fd40da29a777f43656db8eedeeb05f49f676db'],
      print: [79227, '930bd370dda71299a06f2f52246390880e60c23622e629ec90113afd0c75e6ec'],
    },
    es: {
      digital: [120573, '5a4e59dad55274a283c00120db45a88d51feb4af3620d1fcfaf6799b896900d1'],
      print: [79318, 'd772130c22b999a7c7603411720eb10df68617d8fcf540aacb640d7d6ac5dfe6'],
    },
    de: {
      digital: [120587, '9c20fb5a211cd8d9784091d48b79a6e64b6175d0ba29e29366c4dd1405833c12'],
      print: [79249, '75b23d9a9cb8946070199c0ec14b9c3f9bebd29c3f908fa94aeeee4d32251dde'],
    },
  },
  'four-weeks-to-get-started': {
    en: {
      digital: [88031, '86b9092471807df0831f202d197f763bd46740645352a63938cf8dfa2489fea0'],
      print: [78592, 'd63427973646be8b7ca4a57d6c70840ea13ca170aace1053b7d25ba9cd29ecdc'],
    },
    'pt-BR': {
      digital: [88578, '78e56d42dfa4e6a7ec02ea292f585de0fd2f90b03c41c391cad92225fbfa1a63'],
      print: [79196, 'e4bc6eeeb8bfe5d74c4d61f0c408cb1d7a42f4339d4d63bb1c9a37e2497745d5'],
    },
    es: {
      digital: [88542, '489896819b782c0493ac72675bc5ecb02c1f43792419c4c542081bedb6caf370'],
      print: [79097, '76d4379fcc190ae31439a3bfe3dc84cfcd6cb7c165f651d20288fcef7eb6b624'],
    },
    de: {
      digital: [88613, '1c2b6439ad487b799e8cd3d893dc887c8324f236670a3ab06b32c7c8055150d0'],
      print: [79098, 'ef96cc95058fc2f422f1ecee90551c26e144e77e0955525cbde9e74c49bf7edf'],
    },
  },
};
/**
 * The texts, block by block, and the pictures as they were read and looked at in each language. The page and its
 * catalogue cannot confirm each other: two swapped help lines, or an English one on the German page, agree with
 * themselves. Per block, so a second workbook's texts leave the first one's fingerprints as they were (docs #460: the
 * first workbook's four blocks keep the values they had on main). After an approved change, update the value here, on
 * purpose and only for that block and language.
 */
const REVIEWED_TEXTS: Record<SupportedLocale, Record<string, string>> = {
  en: {
    seo: '243e59333172cf15f1e9572cce73473a789c8095c0659a2753b6deaa19c97d37',
    views: '31375bb3298748051946192eb842dd93dab75fb8986d3fed8ff00e3100a9ff71',
    intro: '84bfa71ae582c21b9832eeb3d68d94635b8618b608fd0a5d5b4e3bca335df8db',
    workbook: '40de6152300fc305894d2f76960df4bf7ec3b417be4e9d876aa167e808bae597',
    savingSpace: '57816b604dd056c4a6bf7488f84c4a83ec4c1a928721e44cfc150027afbf31f6',
    oneAmount: '50f7cd5d34adf8bcddc92fd6536415fb356cfc5fac1a64950d76caeaad7e12dc',
    challenges: 'f40232a385565e69e0b64f2500ad47f195e267cb6d42becab49345ae874634f2',
  },
  'pt-BR': {
    seo: '1b1896d9a52fc2b86d42cd5068f614500d8fe189ad6ca876b4a6823688a8a45e',
    views: '397ea3211e02a674bd4283d38e4333765533333b6d5f2c8a8f167855386da629',
    intro: '4350547199c54829dc177cab6bbba9928f724ceca83d020d9220262b72930b0c',
    workbook: '4e8fefe4ebef0cebc5d332e86a541a18096f956a5f39eb917b25cb0d6e637856',
    savingSpace: '12784d00f3886ca3c46525dae2e877f903a5741db22044835ffcd55615d471e7',
    oneAmount: '4f68fabdc66bf6bab43e6a6281df9436b5dbfabaf6a2572e8c647f06a2594b75',
    challenges: '3bf44c623cde66ae83864de529abf5cd512081f311bd5b802779adc5fbb33710',
  },
  es: {
    seo: '4e8635d28bd99e64e37af41a862a533e8fb526a9ec4e1852a739403ed81a9b61',
    views: 'd85e45aa8365ba8cf47a1f0a9be674fe94c8fdb7979f6aedd25954d0508b00a8',
    intro: 'e4cf9e8f2452bfeb00c52acfb16ab728b48458023b77d3a33f2e94193e415e35',
    workbook: '6d991fdd7bfb445ff798cd093d4acb66164a89e62a9f4e19dc9bbb78c4f81754',
    savingSpace: 'dc3d7b448221dbf2837855a01a54d0528708748d62fdb6791a3c7cb5fbbd8ae0',
    oneAmount: '35d6011ec9e501e55bceee0a729c6381b5cf28435bfacaefe5eb6df8ee5f7642',
    challenges: 'cf0115ebe2ff7aa65073f69aed5b4040aeb02bc54bf05deceedcaeefbb6749fe',
  },
  de: {
    seo: 'ae0a2d2be7b6c0c98e13ed48c0a9879ae5b30049d38c18338d22bb782871c1b8',
    views: '7dc2e40743883d2b17b701110f7d73bd21558dce4030190baad3001697e344a6',
    intro: 'd11b9c2604bf004433cbbb6bd3b9267bffc2b99aa69dea44aec67ececfc413a3',
    workbook: '70358aa92e1659adb12dabfa0f3d1032537f9b723fcc31650c5e6fee52c0510e',
    savingSpace: '3cce2db55b93ba14fecbb6bfb15b82de2f950ec55e4cbbdc1e91f020b8109208',
    oneAmount: '0fbe08460a80c1ec39877cfa0d4cdb97ada9559d2ced33c9a607a5f463f1568b',
    challenges: '68dd9308d74fccf04f01f97428c3225bfd82048699f9f2ecba19b96c427258c0',
  },
};
const REVIEWED_PICTURES: Record<
  Resource['id'],
  Record<SupportedLocale, { cover: string; shareImage: string }>
> = {
  'adelaide-money-workbook': {
    en: {
      cover: 'bfcdff79d5c942978bdc0bc676508cd89670f18383b0f76f1d3c096fe3d086cd',
      shareImage: 'a90ca70fc31f12cf4b27bfa2596222a75ee1d17a6a084a801f200e38984cabc8',
    },
    'pt-BR': {
      cover: '6263a3c10326afb70e2b03a0988dc7c1922162e7d9d8db2d72ac49de468adfd9',
      shareImage: '23d2a7586edf4a998ed7c13f7e1510e50f5effe0779069c5a42f0762aa275274',
    },
    es: {
      cover: '8d61038dcc76000476f51e5cb74fb3c1854a320cfaf90b0c81b05057f5e4a0bd',
      shareImage: 'd851dc0eb162cb886b79f857e78d2123895d867e10905627d794f42f86e6f31b',
    },
    de: {
      cover: '9c9db6901ffff7800763f05703de10428e45d624434824f75883aba8eafa5870',
      shareImage: '55c0e75e1ff8dfbe521f6abb5318b4f19b3766fd480760691da3568fd5113489',
    },
  },
  'where-could-this-money-come-from': {
    en: {
      cover: '533d09bec7eba5cb9b8e74a4cb0cc4f5792697d4619d502a9996fd7e95ecdc8f',
      shareImage: 'a1f9fcba5047ccccfc231066b092fdc88d8e7e861154434c68da00bfb4d113e5',
    },
    'pt-BR': {
      cover: 'e2ab9848389b121253aee64b550c3ded8cf72ebcf24485099d0de04393a3458d',
      shareImage: '5106a9345c74c0213892878f086c7d243b55beeb85f59674462cee0e18ab9e2f',
    },
    es: {
      cover: 'f3a2536b6767ebb860cd9efb71faa456c189a8eebb5530e251531d40747d4593',
      shareImage: 'f01277d341113a85116e3bee18e8ff87584e3dc1fe12a7992288dfdb5a97050b',
    },
    de: {
      cover: '93b6fdf1240c0e236f324512d3bf158ff59cb95df34ad233cf0493e4cf7fee0b',
      shareImage: 'edb336c6f52dc71f2091d73d835a781e22d02865396a43e800d6d771e422ca01',
    },
  },
  'one-amount-different-paths': {
    en: {
      cover: '0ad075d1ef0fdad3c96548647053946e0e2bd88e388389c7e135072ca6b5aac9',
      shareImage: '6eefc6b02033964a0cf863c73e8871230ec4e2e678b1caddb78ca4aa2223725e',
    },
    'pt-BR': {
      cover: '799555a482720b4167f6e42ee36286bf39ac052d6a3c50b032b47d66e8a8d8b3',
      shareImage: 'e80ad9c7611183c45b3cbd1b646920d9038af87a734036251f61acf5de3ef916',
    },
    es: {
      cover: '40fdf476795a92d04e64f491f57dfb1b0cb406a2b8fdb808f942e40a2260f063',
      shareImage: '81cca24343fc0137fb1e95375833e8ef0fc127e1628a8d13a4a03f25cc50fcb4',
    },
    de: {
      cover: '0aa9a11fddb80b9410749765127e8d9d64b593c139065b77a37aa43e45cee606',
      shareImage: '57a0074293875104470a7541fcd7d7c4fbf74ecee3a7eee47905874bbb06f795',
    },
  },
  'a-little-at-a-time': {
    en: {
      cover: '5a40c661db60ded42bcf96511c9b56ff6495a8b49b47d639be96258d016865ae',
      shareImage: 'e239f9ef936e5ea5145eabb907e507d6f2d2518aa9ea63b46e6936d03a88e4aa',
    },
    'pt-BR': {
      cover: '0caa9649e25745d7ee52475994310573c4bf4075e6e725df24533c367dd2c418',
      shareImage: 'e53a420aff4f753b01141ae4c357615e3b35e437e63a41abdf7d7134e32fb40c',
    },
    es: {
      cover: '2a604ac4e3c4808e6a14f4e4fe71c5e5b881ffd36ba24b9c43e0f022d8dc45cc',
      shareImage: '66c2f09a24dc125fbed1e7388ed910e119dc2f4c08c03731a0fafd2f68dde810',
    },
    de: {
      cover: '60ba248c60e28052b244496fceb870cc81d1352c7f41001e3b96a1d72c62de7f',
      shareImage: 'e2826d56b353f25ca5af10edd681527136e027216fa8fb4d56b12b6f845a5901',
    },
  },
  'at-my-own-pace': {
    en: {
      cover: '845c846d27c16379147bebad9ce8456689cef78ae124731d4e730bda767b1fda',
      shareImage: 'b99d1be0cc5d4a2da6c8fec0c4ab201f46374d1785b99bf310a81d9dcb536ad5',
    },
    'pt-BR': {
      cover: '32d8b055d5d280ad8268b49cab7fb83ecae222f20649106b36d9069edd2bc9aa',
      shareImage: 'd612a74582f79def2520b55fe3b089c3308f43d718cbf6a1709d8de5f21f9850',
    },
    es: {
      cover: 'de1a33792d373d6ac65211240f63789a6eac10b8c42e2ee47bf43c29b37b1acf',
      shareImage: '37acc5f9892190ba1f2fb85b0858bfe3ddfcc9f631e8026fa3f57098f205569c',
    },
    de: {
      cover: '44faa856355f2d2fe36b6bcd58a3f3558ca6921ac64da8ad22d5898823dfa4f9',
      shareImage: 'de3592ba1d21d97783b6cceb3636123805369a118bd4cf830594e317a752750a',
    },
  },
  'a-plan-to-get-there': {
    en: {
      cover: 'd6b225e7df7c29b8874acbfa80e478a6ca34a388732f7cd75bfdd4f809426c44',
      shareImage: '75b6e695cf99b2b5c615a8af050c4f08b1266327dafeab186e4a0bba49f230ce',
    },
    'pt-BR': {
      cover: 'ce49f984374a072c23e53873589e39fc51a022cc5007ba74e70d1d09268dc1ce',
      shareImage: 'c9e722467bee0147be4ed36ea0689890851d74775327ca4883fd03bbef5d8904',
    },
    es: {
      cover: 'c3944d415fb5728e9a6bea74aae455ccefa455cc5588b18293420a5e11f176c8',
      shareImage: '4edc598e32bc7f25d3e8773ac462ecfef445e18b46e7839473f400c9b1c8fc9d',
    },
    de: {
      cover: '972f2b27f7a0735069ff5901673d80724754d9f42c6f2da3007a692effbb0805',
      shareImage: '0a9cfa267701c822da7a6187fa2e5b07dc909f188986ecfba7ccbf0225a01ef3',
    },
  },
  'four-weeks-to-get-started': {
    en: {
      cover: 'acfb31b7b9e08811e0bf51bac168b62e1d24b126ba40352a8a4fd256a169a04c',
      shareImage: '04411b749f3e29ee64eda024ba0cff6acc126b0fb927aaad4a6851baf7d3fd0d',
    },
    'pt-BR': {
      cover: '9589321b49469fce47d1a1cbb9bb79f85cf8620ceef01b1b93d7986e6a3ce184',
      shareImage: 'c0bab0fe32e88f6f263fd3b271d358c1238566bede9d549325bff26ac1d4ca84',
    },
    es: {
      cover: '6c1706503dea7b0797731cba31280524e940b23ab1a01904f017466019631db2',
      shareImage: 'e3130b942587dacccb05a3c00dd53a5377644e31c6e6d14d9089ee2099373525',
    },
    de: {
      cover: '649e9ae46fb2f423b87e74fc44fa27f6ec02dbc2127101d736e1c5aa7e07ec24',
      shareImage: 'b87c8ad834683f5e271fb85b19532d6f59d1d6b0858bac7c734292f5e1a7c4a4',
    },
  },
};
/**
 * Approved cover lines that carry a dash, kept word for word because they are printed on the approved PDF (docs #462,
 * the German cover of "Four weeks to get started"). A new one is a deliberate, reviewed addition here.
 */
const REVIEWED_DASHES = new Set([
  'Vier kleine Gespräche, um entspannter über Geld nachzudenken – auch ohne ein Sparziel.',
]);
const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
/** The words on each cover: title and subtitle, as approved (docs #427, #460). */
const COVER: Record<Resource['id'], Record<SupportedLocale, [string, string]>> = {
  'adelaide-money-workbook': {
    en: ['Conversations with Adelaide', 'Money in everyday life'],
    'pt-BR': ['Conversas com Adelaide', 'O dinheiro na vida da gente'],
    es: ['Conversaciones con Adelaide', 'El dinero en nuestra vida'],
    de: ['Gespräche mit Adelaide', 'Geld in unserem Alltag'],
  },
  'where-could-this-money-come-from': {
    en: [
      'Where could this money come from?',
      'Small choices without giving up the things you enjoy.',
    ],
    'pt-BR': [
      'De onde pode vir esse dinheiro?',
      'Pequenas escolhas, sem deixar de aproveitar a vida.',
    ],
    es: [
      '¿De dónde podría salir ese dinero?',
      'Pequeñas decisiones sin dejar de disfrutar de la vida.',
    ],
    de: [
      'Woher könnte das Geld kommen?',
      'Kleine Entscheidungen, ohne auf die schönen Dinge im Leben zu verzichten.',
    ],
  },
  // Docs #480: the covers of the eight files, word for word (title; the subtitle's two cover lines joined).
  'one-amount-different-paths': {
    en: [
      'One amount, different paths',
      'When money comes in, you can take your time to think about what to do with it.',
    ],
    'pt-BR': [
      'Um dinheiro, vários caminhos',
      'Quando chega uma quantia, dá para pensar com calma no que fazer com ela.',
    ],
    es: [
      'Una cantidad, varios caminos',
      'Cuando llega una cantidad, puedes pensar con calma qué hacer con ella.',
    ],
    de: [
      'Ein Betrag, viele Wege',
      'Wenn ein Betrag ankommt, kannst du in Ruhe überlegen, was du damit machst.',
    ],
  },
  // From the approved covers, word for word (docs #515, comment 8204281137).
  'a-little-at-a-time': {
    en: [
      'A little at a time',
      'Break a goal into small deposits that fit your life. At your own pace.',
    ],
    'pt-BR': [
      'Um pouco de cada vez',
      'Divida uma meta em pequenos depósitos que caibam na sua vida. No seu tempo.',
    ],
    es: ['Poco a poco', 'Divide una meta en pequeños aportes que encajen en tu vida. A tu ritmo.'],
    de: [
      'Schritt für Schritt',
      'Teile dein Sparziel in kleine Beträge auf, die zu deinem Leben passen. In deinem eigenen Tempo.',
    ],
  },
  'at-my-own-pace': {
    en: ['At my own pace', 'Choose between different amounts, depending on what fits your life.'],
    'pt-BR': ['No meu ritmo', 'Escolha entre valores diferentes, conforme o que cabe na sua vida.'],
    es: ['A mi ritmo', 'Elige entre distintas cantidades, según lo que encaje en tu vida.'],
    de: [
      'In meinem Tempo',
      'Wähle zwischen verschiedenen Beträgen, je nachdem, was zu deinem Leben passt.',
    ],
  },
  'a-plan-to-get-there': {
    en: ['A plan to get there', 'Choose a date and find a pace that works for your goal.'],
    'pt-BR': [
      'Um plano até lá',
      'Escolha uma data e encontre um ritmo possível para chegar à sua meta.',
    ],
    es: [
      'Un plan para llegar',
      'Elige una fecha y encuentra un ritmo que te permita alcanzar tu meta.',
    ],
    de: [
      'Ein Plan bis dahin',
      'Wähle ein Datum und ein Tempo, mit dem du dein Ziel erreichen kannst.',
    ],
  },
  'four-weeks-to-get-started': {
    en: [
      'Four weeks to get started',
      'Four small conversations to think about money more calmly, without needing a goal.',
    ],
    'pt-BR': [
      'Quatro semanas para começar',
      'Quatro conversas pequenas para olhar o dinheiro com mais calma, sem precisar ter uma meta.',
    ],
    es: [
      'Cuatro semanas para empezar',
      'Cuatro pequeñas conversaciones para mirar el dinero con más calma, sin necesidad de tener una meta.',
    ],
    de: [
      'Vier Wochen für den Anfang',
      'Vier kleine Gespräche, um entspannter über Geld nachzudenken – auch ohne ein Sparziel.',
    ],
  },
};
/** The #460 short description, approved word for word. */
const ABOUT_W2: Record<SupportedLocale, string> = {
  en: 'A workbook of conversations and simple comparisons to see whether small changes could make room for saving without giving up what matters.',
  'pt-BR':
    'Um caderno de conversas e contas simples pra descobrir se pequenas mudanças podem abrir espaço para guardar, sem deixar de lado o que importa.',
  es: 'Un cuaderno de conversaciones y comparaciones sencillas para descubrir si pequeños cambios pueden abrir espacio para ahorrar sin renunciar a lo que importa.',
  de: 'Ein Arbeitsheft mit Gesprächen und einfachen Vergleichen: Entdecke, ob kleine Veränderungen Spielraum zum Sparen schaffen, ohne auf Wichtiges zu verzichten.',
};

/** What a PDF holds, its compressed parts included. */
function pdfFacts(bytes: Buffer) {
  const raw = bytes.toString('latin1');
  const parts = [raw];
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const end = raw.indexOf('endstream', m.index);
    try {
      parts.push(inflateSync(bytes.subarray(m.index + m[0].length, end)).toString('latin1'));
    } catch {
      // not a compressed part
    }
  }
  const count = (re: RegExp) => parts.reduce((n, p) => n + [...p.matchAll(re)].length, 0);
  return {
    pages: count(/\/Type\s*\/Page(?![A-Za-z])/g),
    fields: count(/\/FT\s*\/(Tx|Btn|Ch|Sig)\b/g),
    active: count(
      /\/S\s*\/(JavaScript|Launch|SubmitForm|ImportData)(?=[\s()<>[\]{}/%])|\/(JS|OpenAction)(?=[\s()<>[\]{}/%])|\/AA\s*(<<|\d+ \d+ R)/g
    ),
    // A checkbox marked Required (field flag bit 2) is announced as required by screen readers; the challenge
    // checkboxes are optional (Dot's PDF review; DR-2026-12-30-learn-challenge-pdf-required-flag-choice-a).
    requiredBoxes: parts.reduce(
      (n, p) =>
        n +
        [...p.matchAll(/\/FT\s*\/Btn[^>]*?\/Ff\s+(\d+)|\/Ff\s+(\d+)[^>]*?\/FT\s*\/Btn/g)].filter(
          (m) => Number(m[1] ?? m[2]) & 2
        ).length,
      0
    ),
  };
}

const every = RESOURCES.flatMap((r) =>
  SUPPORTED_LOCALES.flatMap((l) => RESOURCE_VARIANTS.map((v) => [r.id, l, v, r] as const))
);

describe('the files', () => {
  it.each(every)('should be the approved file: %s, %s, %s', (id, l, v, r) => {
    const file = r.editions[l].files[v];
    const bytes = readFileSync(path.join(PUBLIC, file.href));
    expect([bytes.length, sha256(bytes)]).toEqual(APPROVED[id][l][v]);
    expect([file.bytes, file.sha256]).toEqual(APPROVED[id][l][v]);
    expect(file.href).toMatch(new RegExp(`^/assets/downloads/${id}/${l}/[A-Za-z0-9-]+\\.pdf$`));
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdfFacts(bytes)).toEqual({
      pages: r.pages,
      fields: v === 'digital' ? r.fields : 0,
      active: 0,
      requiredBoxes: 0,
    });
  });

  it('should keep the first two workbooks as they were, and the third at 12 pages and 34 fields', () => {
    expect([WORKBOOK.pages, WORKBOOK.fields]).toEqual([12, 46]);
    expect([SAVING_SPACE_WORKBOOK.pages, SAVING_SPACE_WORKBOOK.fields]).toEqual([10, 19]);
    expect([ONE_AMOUNT_WORKBOOK.pages, ONE_AMOUNT_WORKBOOK.fields]).toEqual([12, 34]);
    expect(WORKBOOK.editions.en.files.digital.href).toBe(
      '/assets/downloads/adelaide-money-workbook/en/conversations-with-adelaide-fillable.pdf'
    );
  });

  it('should give each file of the third workbook its own language and its cover title', () => {
    // Read from the file itself, not from the lists above: a right hash under the wrong language's name fails here.
    const LANG: Record<SupportedLocale, string> = {
      en: 'en-US',
      'pt-BR': 'pt-BR',
      es: 'es-ES',
      de: 'de-DE',
    };
    for (const l of SUPPORTED_LOCALES)
      for (const v of RESOURCE_VARIANTS) {
        const { href } = ONE_AMOUNT_WORKBOOK.editions[l].files[v];
        const raw = readFileSync(path.join(PUBLIC, href)).toString('latin1');
        expect(raw.match(/\/Lang \(([^)]*)\)/)?.[1], href).toBe(LANG[l]);
        const title = (raw.match(/\/Title \(((?:\\.|[^)])*)\)/)?.[1] ?? '')
          .replace(/\\([0-7]{3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8)))
          .replace(/\\(.)/g, '$1');
        expect(title, href).toContain(COVER['one-amount-different-paths'][l][0]);
      }
  });

  it('should notice an added page, field or script when a file changes', () => {
    const { href } = WORKBOOK.editions.en.files.print;
    const planted = Buffer.concat([
      readFileSync(path.join(PUBLIC, href)),
      Buffer.from(
        '<</Type /Page>><</FT /Tx>><</S /JavaScript /JS (x)>><</S /Launch >><</S /SubmitForm >><</AA 12 0 R>><</AA <<>>'
      ),
    ]);
    expect(pdfFacts(planted)).toEqual({ pages: 13, fields: 1, active: 6, requiredBoxes: 0 });
    const box = Buffer.from(
      '<</FT /Btn /Ff 2 /T (x)>> <</Ff 2 /FT /Btn>> <</FT /Btn /Ff 0>> <</FT /Tx /Ff 2>>'
    );
    expect(pdfFacts(box).requiredBoxes).toBe(2);
  });

  it('should read a name only where it ends, not inside encoded data', () => {
    // The English #460 files carry the bytes "/JS3K" inside an encoded picture: another name, not a script key.
    const facts = (text: string) => pdfFacts(Buffer.from(text));
    expect(facts('Jr`W/JS3Kr-*>ril /OpenActionX /S /JavaScriptish').active).toBe(0);
    expect(
      facts('<</JS (x)>> <</JS<414243>>> <</JS/Name>> <</JS 12 0 R>> <</OpenAction[3 0 R]>>').active
    ).toBe(5);
  });

  it.each(RESOURCES.map((r) => [r.id, r] as const))(
    'should be the only files in the folder of %s, with a cover and a share picture per language',
    (id, r) => {
      const base = `/assets/downloads/${id}`;
      const found = readdirSync(path.join(PUBLIC, base), { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== '.DS_Store')
        .map((f) => path.join(f.parentPath, f.name).slice(PUBLIC.length));
      const known = SUPPORTED_LOCALES.flatMap((l) => {
        const { cover, shareImage, files } = r.editions[l];
        return [cover, shareImage, files.digital.href, files.print.href];
      });
      expect(new Set(known).size).toBe(16);
      expect(found.sort()).toEqual(known.sort());
      for (const l of SUPPORTED_LOCALES) {
        const jpeg = readFileSync(path.join(PUBLIC, r.editions[l].shareImage));
        expect(jpeg.subarray(0, 2).toString('hex')).toBe('ffd8');
        expect(jpeg.length).toBeLessThan(200_000);
        expect(readFileSync(path.join(PUBLIC, r.editions[l].cover)).length).toBeLessThan(80_000);
      }
    }
  );
});

describe.each(SUPPORTED_LOCALES)('the texts in %s', (l) => {
  const t = texts(l);
  const all: string[] = [];
  (function walk(o: unknown) {
    if (typeof o === 'string') all.push(o);
    else Object.values(o as object).forEach(walk);
  })(t);

  const flat: Record<string, string> = {};
  (function flatten(o: object, prefix: string) {
    for (const [k, v] of Object.entries(o))
      if (typeof v === 'string') flat[`${prefix}${k}`] = v;
      else flatten(v, `${prefix}${k}.`);
  })(t, 'tools-resources.');

  it('should be the reviewed texts, block by block, and the reviewed pictures', () => {
    const blocks = Object.fromEntries(
      Object.entries(t).map(([k, v]) => [k, sha256(JSON.stringify(v))])
    );
    expect(blocks).toEqual(REVIEWED_TEXTS[l]);
    const file = (href: string) => sha256(readFileSync(path.join(PUBLIC, href)));
    for (const r of RESOURCES)
      expect(
        { cover: file(r.editions[l].cover), shareImage: file(r.editions[l].shareImage) },
        r.id
      ).toEqual(REVIEWED_PICTURES[r.id][l]);
  });

  it('should carry the title of each cover and follow the house rules', () => {
    for (const r of RESOURCES) {
      const { title, subtitle } = resourceHeading(r, flat);
      expect([title, subtitle], r.id).toEqual(COVER[r.id][l]);
    }
    expect(t.savingSpace.about).toBe(ABOUT_W2[l]);
    expect(t.workbook.screenReader.split('{learn}')).toHaveLength(2);
    for (const s of all.filter((x) => !REVIEWED_DASHES.has(x)))
      expect(s).not.toMatch(/[–—]|\s-\s|\d\s%|^\s|\s$/);
  });

  it.each(RESOURCES.map((r) => [r.id, r] as const))(
    'should publish the search and share texts and picture of %s',
    async (_id, r) => {
      const seo =
        r.seo === 'seo'
          ? t.seo
          : r.seo === 'savingSpace.seo'
            ? t.savingSpace.seo
            : r.seo === 'oneAmount.seo'
              ? t.oneAmount.seo
              : t.challenges[r.id].seo;
      expect(seo.title.length).toBeLessThanOrEqual(65);
      expect(seo.description.length).toBeGreaterThanOrEqual(50);
      expect(seo.description.length).toBeLessThanOrEqual(170);
      const meta = await generateResourceMetadata(r, l);
      expect([meta.title, meta.description]).toEqual([seo.title, seo.description]);
      const picture = `https://diboas.com${r.editions[l].shareImage}`;
      expect(JSON.stringify(meta.openGraph)).toContain(picture);
      expect(JSON.stringify(meta.twitter)).toContain(picture);
      expect(meta.alternates?.canonical).toBe(`https://diboas.com/${l}${r.path}`);
      const address = (x: string) => `https://diboas.com/${x}${r.path}`;
      expect(meta.alternates?.languages).toEqual({
        ...Object.fromEntries(SUPPORTED_LOCALES.map((x) => [x, address(x)])),
        'x-default': address('en'),
      });
      expect(meta.openGraph).toMatchObject({
        title: seo.title,
        description: seo.description,
        locale: l,
        images: [{ width: 1200, height: 630 }],
      });
      const entry = sitemap().find((e) => e.url === `https://diboas.com/${l}${r.path}`);
      expect(entry?.images).toEqual([picture]);
      expect(entry?.priority).toBe(0.8);
    }
  );
});

describe('the registrations', () => {
  it.each(RESOURCES.map((r) => [r.id, r] as const))(
    'should register %s in the English fallback, llms.txt and the audits',
    (id, r) => {
      const en = texts('en');
      const seo =
        r.seo === 'seo'
          ? en.seo
          : r.seo === 'savingSpace.seo'
            ? en.savingSpace.seo
            : r.seo === 'oneAmount.seo'
              ? en.oneAmount.seo
              : en.challenges[id].seo;
      const config = PAGE_SEO_CONFIG[`tools/resources/${id}`];
      expect([config.title, config.description]).toEqual([seo.title, seo.description]);
      const index = texts('en', 'tools-shared').landing.seo;
      expect([PAGE_SEO_CONFIG.tools.title, PAGE_SEO_CONFIG.tools.description]).toEqual([
        index.title,
        index.description,
      ]);
      const block = r.texts === 'challenge' ? `challenges.${id}` : r.texts;
      const own = r.texts === 'challenge' ? en.challenges[id] : en[r.texts];
      const flatEn = Object.fromEntries(
        Object.entries(own).map(([k, v]) => [`tools-resources.${block}.${k}`, v as string])
      );
      const { title, subtitle, separator } = resourceHeading(r, flatEn);
      const name = separator === ': ' ? `${title}: ${subtitle}` : title;
      expect(read('apps/web/public/llms.txt')).toContain(
        `[${name}](https://diboas.com/en${r.path}): `
      );
      // The audits take one challenge as the sample of their shared template (plan L32).
      if (r.group === 'workbooks' || id === 'a-little-at-a-time')
        for (const file of ['apps/web/.pa11yci.json', 'apps/web/.lighthouserc.json'])
          for (const l of ['en', 'de'])
            expect(read(file), file).toContain(`http://localhost:3000/${l}${r.path}"`);
      for (const spec of ['pageTitles', 'breadcrumbs', 'toolsPayload'])
        expect(read(`tests/e2e/${spec}.spec.ts`), spec).toContain(`/${id}`);
    }
  );

  it('should name the workbooks in the plural on the index once there is more than one', () => {
    // The index's search text said "a free workbook" after the second and third arrived (plan L34 PR 2).
    const PLURAL: Record<SupportedLocale, RegExp> = {
      en: /workbooks/,
      'pt-BR': /e-books/,
      es: /cuadernos/,
      de: /Arbeitshefte/,
    };
    expect(RESOURCES.filter((r) => r.group === 'workbooks').length).toBeGreaterThan(1);
    for (const l of SUPPORTED_LOCALES) {
      const seo = texts(l, 'tools-shared').landing.seo;
      expect(seo.title, l).toMatch(PLURAL[l]);
      expect(seo.description, l).toMatch(PLURAL[l]);
    }
  });

  it('should show the first workbook first, and count neither as a calculator', () => {
    expect(RESOURCES.map((r) => r.id)).toEqual([
      WORKBOOK.id,
      SAVING_SPACE_WORKBOOK.id,
      ONE_AMOUNT_WORKBOOK.id,
      'a-little-at-a-time',
      'at-my-own-pace',
      'a-plan-to-get-there',
      'four-weeks-to-get-started',
    ]);
    expect(SHIPPED_TOOLS).toHaveLength(12);
    for (const r of RESOURCES) expect(SHIPPED_TOOLS as readonly string[]).not.toContain(r.id);
  });

  it('should keep the challenge texts equal to the registry, both ways, in every language', () => {
    // The open template `challenges.${id}` would count a stale block as read: this is what keeps it honest.
    const ids = RESOURCES.filter((r) => r.texts === 'challenge')
      .map((r) => r.id)
      .sort();
    for (const l of SUPPORTED_LOCALES) {
      const blocks = texts(l).challenges;
      expect(Object.keys(blocks).sort(), l).toEqual(ids);
      for (const id of ids)
        expect(Object.keys(blocks[id]).sort(), `${l} ${id}`).toEqual([
          'badge',
          'coverAlt',
          'kind',
          'seo',
          'subtitle',
          'title',
        ]);
      for (const id of ids)
        expect(Object.keys(blocks[id].seo).sort(), `${l} ${id} seo`).toEqual([
          'description',
          'title',
        ]);
    }
  });

  it('should list every challenge in the challenges group, and sample one in the audits', () => {
    for (const r of RESOURCES) expect(r.group === 'challenges', r.id).toBe(r.texts === 'challenge');
    expect(RESOURCES.some((r) => r.id === 'a-little-at-a-time' && r.group === 'challenges')).toBe(
      true
    );
  });

  it('should keep the file list out of browser code', () => {
    const src = path.join(ROOT, 'apps/web/src');
    const client = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__'))
      .filter((f) => /^\s*['"]use client['"]/m.test(readFileSync(path.join(src, f), 'utf8')));
    expect(client.length).toBeGreaterThan(50);
    expect(
      client.filter((f) =>
        /^import (?!type)[^;]*tools-resources\/registry['"]/m.test(
          readFileSync(path.join(src, f), 'utf8')
        )
      )
    ).toEqual([]);
  });
});

describe("resourcePath (a talk's link to a resource, plan L34 §9.3)", () => {
  it('should give the page of a live resource, and nothing for an unknown or missing one', () => {
    expect(resourcePath('one-amount-different-paths')).toBe(
      '/tools/resources/one-amount-different-paths'
    );
    expect(resourcePath('no-such-resource')).toBeNull();
    expect(resourcePath(undefined)).toBeNull();
    // A registry without the workbook (before it went live) renders no link.
    const without = RESOURCES.filter((r) => r.id !== 'one-amount-different-paths');
    expect(resourcePath('one-amount-different-paths', without)).toBeNull();
  });
});

import React from 'react';
import {View,Pressable,ActivityIndicator} from 'react-native';
import {AppText} from './AppText';
import {useAppTheme} from './ThemeProvider';
import {useLanguage} from '../i18n';
type Props={back?:()=>void;refresh?:()=>void;logout?:()=>void;busy?:boolean;refreshing?:boolean;right?:React.ReactNode};
export function SharedHeader({back,refresh,logout,busy=false,refreshing=false,right}:Props){
 const {colors}=useAppTheme();const {language}=useLanguage();const tr=(en:string,my:string)=>language==='my'?my:en;
 const action=(label:string,symbol:string,fn:()=>void,color:string,loading=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy||loading} onPress={fn} style={({pressed})=>({width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:12,opacity:busy?.45:1,backgroundColor:pressed?colors.surfaceSecondary:colors.surface})}>{loading?<ActivityIndicator color={color}/>:<AppText style={{fontSize:24,color,lineHeight:30}}>{symbol}</AppText>}</Pressable>;
 return <View style={{backgroundColor:colors.surface,borderBottomWidth:1,borderColor:colors.border}}><View style={{width:'100%',maxWidth:600,alignSelf:'center',minHeight:56,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:4}}>{back&&action(tr('Back','နောက်သို့'),'‹',back,colors.text)}<View style={{flex:1}}><AppText variant="heading" style={{fontStyle:'italic',fontWeight:'800',color:colors.text}}><AppText variant="heading" style={{fontStyle:'italic',fontWeight:'800',color:colors.primary}}>DG</AppText>Charge</AppText></View>{refresh&&action(tr('Refresh','ပြန်လည်ရယူပါ'),'↻',refresh,colors.primary,refreshing)}{logout&&action(tr('Log out','ထွက်ရန်'),'⇥',logout,colors.danger)}{right}</View></View>;
}

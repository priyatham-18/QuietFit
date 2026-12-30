// Approximate edible portions per 100 g. USDA FoodData Central SR legacy
// references (https://fdc.nal.usda.gov/); paneer is a representative packaged
// full-fat paneer label. Actual brands, recipes, oils and cooking differ.
export type NutrientKey="calories"|"protein"|"fiber"|"carbs"|"fat";
export type Nutrients=Record<NutrientKey,number|null>;
export type Food={id:string;name:string;state:string;diet:"veg"|"nonveg";category:string;aliases:string;vision:string;nutrients:Nutrients;portion:number};
export const nutrientKeys:NutrientKey[]=["calories","protein","fiber","carbs","fat"];
const food=(id:string,name:string,state:string,diet:Food["diet"],category:string,aliases:string,vision:string,portion:number,calories:number,protein:number,fiber:number,carbs:number,fat:number):Food=>({id,name,state,diet,category,aliases,vision,portion,nutrients:{calories,protein,fiber,carbs,fat}});
export const foods:Food[]=[
 food("paneer","Paneer","Plain, full-fat (example label)","veg","Dairy","cottage cheese malai paneer","white cubes of Indian paneer cheese",100,296,20,0,4.5,22),
 food("tofu","Firm tofu","Plain, drained","veg","Soy","bean curd tofu","plain firm tofu cubes",100,144,17.3,2.3,2.8,8.7),
 food("soybeans","Soybeans","Cooked, plain","veg","Legumes","soya soybean","cooked yellow soybeans",100,172,18.2,6,8.4,9),
 food("lentils","Lentils / dal","Cooked, plain","veg","Legumes","dal masoor red lentil dhal dhal curry","plain cooked lentils or Indian dal",150,116,9.02,7.9,20.1,.38),
 food("chickpeas","Chickpeas / chana","Cooked, plain","veg","Legumes","chana garbanzo chole","boiled chickpeas",150,164,8.86,7.6,27.42,2.59),
 food("kidney","Kidney beans / rajma","Cooked, plain","veg","Legumes","rajma red bean","cooked red kidney beans",150,127,8.67,7.4,22.8,.5),
 food("mung","Mung beans / moong","Cooked, plain","veg","Legumes","moong mung green gram","cooked green mung beans",150,105,7.02,7.6,19.2,.38),
 food("yogurt","Greek yogurt","Plain, nonfat","veg","Dairy","curd greek yogurt hung curd","plain white Greek yogurt in a bowl",150,59,10.2,0,3.6,.39),
 food("curd","Plain yogurt / curd","Whole milk, unsweetened","veg","Dairy","dahi curd yogurt","plain white Indian curd",150,61,3.47,0,4.66,3.25),
 food("milk","Milk","Whole, plain","veg","Dairy","doodh milk","glass of plain milk",200,61,3.15,0,4.8,3.25),
 food("peanuts","Peanuts","Dry roasted, unsalted","veg","Nuts","groundnuts peanut","dry roasted peanuts",30,587,24.35,8.4,21.26,49.66),
 food("almonds","Almonds","Raw","veg","Nuts","badam almonds","raw whole almonds",30,579,21.15,12.5,21.55,49.93),
 food("oats","Rolled oats","Dry, uncooked","veg","Grains","oatmeal dry oats","dry rolled oats",40,379,13.15,10.1,67.7,6.52),
 food("rice","White rice","Cooked, plain","veg","Grains","rice chawal boiled rice","plain cooked white rice",150,130,2.69,.4,28.2,.28),
 food("brownrice","Brown rice","Cooked, plain","veg","Grains","brown rice","cooked brown rice",150,123,2.74,1.6,25.6,.97),
 food("quinoa","Quinoa","Cooked, plain","veg","Grains","quinoa","cooked quinoa grains",150,120,4.4,2.8,21.3,1.92),
 food("banana","Banana","Raw, peeled","veg","Fruit","banana arati","peeled banana",118,89,1.09,2.6,22.84,.33),
 food("apple","Apple","Raw, with skin","veg","Fruit","apple","fresh apple",150,52,.26,2.4,13.81,.17),
 food("broccoli","Broccoli","Raw","veg","Vegetables","broccoli","green broccoli florets",100,34,2.82,2.6,6.64,.37),
 food("egg","Eggs","Hard-boiled, without shell","nonveg","Eggs","egg boiled anda egg whites","whole hard boiled eggs",50,155,12.58,0,1.12,10.61),
 food("chicken","Chicken breast","Roasted, skinless","nonveg","Poultry","chicken cooked breast grilled","grilled skinless chicken breast",120,165,31,0,0,3.57),
 food("salmon","Salmon","Cooked, Atlantic","nonveg","Fish","fish salmon grilled","cooked salmon fillet",100,206,22.1,0,0,12.35),
 food("tuna","Tuna","Canned in water, drained","nonveg","Fish","tuna fish","canned light tuna fish",100,116,25.5,0,0,.82),
 food("prawns","Prawns / shrimp","Cooked, plain","nonveg","Seafood","prawns shrimp","cooked prawns or shrimp",100,99,24,0,.2,.3),
];
export function scaleNutrients(values:Nutrients,grams:number):Nutrients{
 return Object.fromEntries(nutrientKeys.map(k=>[k,values[k]===null?null:Math.round(values[k]!*grams)/100])) as Nutrients;
}
export function proteinReference(weight:number,kind:"adult"|"training"){
 return kind==="training"?{low:Math.round(weight*1.2),high:Math.round(weight*2)}:{low:Math.round(weight*.8),high:null};
}

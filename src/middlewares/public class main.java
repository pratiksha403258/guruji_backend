public class main {
    public static void main(String[] args){
        system.out.println("Hello , World!");
    }
}

//data types:

int age = 25;
double price = 19.23;
char grade = 'A';
boolean inActive = true;
String name "john";

//Operators

+ - * / %  //arithmetic
== != >< >= <= //comparison



//Conditionals
if (age >= 18){
    System.out.println("Adult");
}else if (age >= 13 ){
    system.out.println("teen");
}else {
    System.out.println("child");
}

//Switch
switch(day){
    case 1 : system.out.println("mon");
    break;
    case 2 : System.out.println("Tue");
    break;
    default : System.out.println("other");
}


//Loops

for(int i=0; i<5; i++){
    System.out.prontln(i);
}

//while 
 int i = 0;
 while (i < 5){
    System.out.println(i);
    i++;
 }

 //Arrays
 int[] numbers = {1,2,3,4,5};
 String[] names = new string[3];
 numbers[0] = 10;
 System.out.println(numbers.length);


 //methods
  public static int add (int a ,int b){
    return a+b;
  }//call add (3,5);


  // Classes & Objects (OOP)

  public class dog {
    String name ;
    int age;

    //constructor 
    public Dog(String name, int age){
        this.name = name;
        this.age = age;
    }

    //method 
    public void bark(){
        System.out.println (name + "says woof!"); 
    }
  }


  // There are 4 pillars of oops 

 /*
 Encapsulation private field + getter/setters
 Inheritance resuabality of code the class puppy extends Dog{}
 Polymorphism overides methods with @override
 abstraction abstract class / interface
  */ 

 // collections
 import java.util.ArrayList;
 import java.util.HashMap;

 ArrayList<String> List =  new ArrayList<>();
 list.add("apple");
 list.get(0);

 HashMap<String, Integer>map = new HashMap<>();
 map.put("age" , 25);
 map.get("age");

 // Exception handling 
 
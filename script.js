// =====================================
// Customer Management System
// Main JavaScript File
// =====================================


// الحصول على بيانات العملاء من LocalStorage

let customers = JSON.parse(
    localStorage.getItem("customers")
) || [];


// العميل الذي يتم تعديله

let currentEditIndex = null;



// =====================================
// Save Data Function
// =====================================

function saveCustomers(){

    localStorage.setItem(
        "customers",
        JSON.stringify(customers)
    );

}



// =====================================
// Update Dashboard
// =====================================

function updateDashboard(){


    let customerCount =
        document.getElementById("customerCount");


    let lineCount =
        document.getElementById("lineCount");


    let lastCustomer =
        document.getElementById("lastCustomer");



    if(customerCount){


        customerCount.innerText =
            customers.length;

    }



    let totalLines = 0;


    customers.forEach(customer => {


        totalLines += customer.phones.length;


    });



    if(lineCount){


        lineCount.innerText =
            totalLines;

    }



    if(lastCustomer){


        if(customers.length > 0){


            lastCustomer.innerText =
            customers[customers.length - 1].name;


        }else{


            lastCustomer.innerText =
            "لا يوجد";


        }

    }


}



// تشغيل Dashboard عند فتح الصفحة

updateDashboard();




// =====================================
// Add New Phone Input
// =====================================


let addPhoneBtn =
document.getElementById("addPhone");


if(addPhoneBtn){


addPhoneBtn.addEventListener(
"click",
function(){


    let container =
    document.getElementById("phoneContainer");



    let div =
    document.createElement("div");


    div.className =
    "phone-item";



    div.innerHTML = `

    <label>
        رقم الخط
    </label>

    <input 
    type="text"
    class="phoneInput"
    placeholder="09xxxxxxxx">


    <button 
    type="button"
    class="delete-btn removePhone">

    حذف

    </button>

    `;



    container.appendChild(div);



});

}




// حذف خانة رقم

document.addEventListener(
"click",
function(e){


    if(
        e.target.classList.contains(
            "removePhone"
        )
    ){


        e.target.parentElement.remove();


    }


});
// =====================================
// Add Customer
// =====================================


let customerForm =
document.getElementById("customerForm");


if(customerForm){


customerForm.addEventListener(
"submit",
function(e){


    e.preventDefault();



    let name =
    document.getElementById(
        "customerName"
    ).value.trim();



    let phoneInputs =
    document.querySelectorAll(
        ".phoneInput"
    );



    let phones = [];



    phoneInputs.forEach(input => {


        let phone =
        input.value.trim();



        if(phone !== ""){

            phones.push(phone);

        }


    });



    // التحقق من الاسم

    if(name === ""){


        alert(
            "يرجى كتابة اسم الزبون"
        );

        return;

    }



    // التحقق من وجود رقم

    if(phones.length === 0){


        alert(
            "أضف رقم خط واحد على الأقل"
        );

        return;


    }




    // منع تكرار رقم الخط

    let duplicate =
    phones.some(
        (phone,index)=>
        phones.indexOf(phone)!==index
    );



    if(duplicate){


        alert(
            "لا يمكن إضافة نفس الرقم أكثر من مرة"
        );


        return;


    }





    // منع تكرار العميل

    let exists =
    customers.some(
        customer =>
        customer.name === name
    );



    if(exists){


        alert(
            "هذا الزبون موجود مسبقاً"
        );


        return;


    }





    let newCustomer = {


        id: Date.now(),

        name:name,

        phones:phones,

        date:
        new Date().toLocaleDateString()



    };




    customers.push(newCustomer);



    saveCustomers();



    alert(
        "تمت إضافة الزبون بنجاح"
    );



    customerForm.reset();



    updateDashboard();


});

}






// =====================================
// Search Customer
// =====================================


let searchBtn =
document.getElementById(
"searchBtn"
);



if(searchBtn){


searchBtn.addEventListener(
"click",
function(){


    let searchValue =
    document.getElementById(
        "searchInput"
    ).value.trim();



    let result =
    document.getElementById(
        "searchResult"
    );



    let found =
    customers.filter(
        customer =>
        customer.name
        .includes(searchValue)
    );



    if(found.length === 0){


        result.innerHTML = `

        <div class="empty">

        لا يوجد زبون بهذا الاسم

        </div>

        `;


        return;


    }




    result.innerHTML = "";




    found.forEach(customer=>{


        result.innerHTML += `


        <div class="result-card">


        <h3>
        ${customer.name}
        </h3>


        <p>
        عدد الخطوط:
        ${customer.phones.length}
        </p>



        <ul class="line-list">

        ${
          customer.phones.map(phone => `
    <div class="phone-action-item">

        <span class="phone-number">
            📱 ${phone}
        </span>

        <div class="phone-actions">

            <a href="tel:${phone}" class="call-btn">
                📞 اتصال
            </a>

            <button
                type="button"
                class="copy-btn"
                onclick="copyPhone('${phone}')">
                📋 نسخ
            </button>

        </div>

    </div>
`).join("")
        }


        </ul>


        </div>


        `;


    });



});


}
// =====================================
// Edit Customer - Load Data
// =====================================


let loadCustomerBtn =
document.getElementById(
"loadCustomer"
);



if(loadCustomerBtn){


loadCustomerBtn.addEventListener(
"click",
function(){


    let searchName =
    document.getElementById(
        "editSearch"
    ).value.trim();



    let index =
    customers.findIndex(
        customer =>
        customer.name === searchName
    );



    if(index === -1){


        alert(
            "الزبون غير موجود"
        );


        return;


    }



    currentEditIndex = index;



    let customer =
    customers[index];



    document.getElementById(
        "editForm"
    ).style.display =
    "block";



    document.getElementById(
        "editName"
    ).value =
    customer.name;



    let phoneBox =
    document.getElementById(
        "editPhones"
    );



    phoneBox.innerHTML = "";



    customer.phones.forEach(phone=>{


        createEditPhone(phone);


    });



});


}




// =====================================
// Create Edit Phone Input
// =====================================


function createEditPhone(phone=""){


    let box =
    document.getElementById(
        "editPhones"
    );



    let div =
    document.createElement(
        "div"
    );


    div.className =
    "phone-item";



    div.innerHTML = `


    <label>
    رقم الخط
    </label>


    <input
    type="text"
    class="editPhone"
    value="${phone}">



    <button
    type="button"
    class="delete-btn removePhone">

    حذف

    </button>


    `;



    box.appendChild(div);


}





// =====================================
// Add Phone In Edit
// =====================================


let addEditPhone =
document.getElementById(
"addEditPhone"
);



if(addEditPhone){


addEditPhone.addEventListener(
"click",
function(){


    createEditPhone();


});


}






// =====================================
// Save Edit
// =====================================


let editForm =
document.getElementById(
"editForm"
);



if(editForm){


editForm.addEventListener(
"submit",
function(e){


    e.preventDefault();



    if(currentEditIndex === null){


        return;


    }



    let name =
    document.getElementById(
        "editName"
    ).value.trim();



    let inputs =
    document.querySelectorAll(
        ".editPhone"
    );



    let phones=[];



    inputs.forEach(input=>{


        if(input.value.trim() !== ""){


            phones.push(
                input.value.trim()
            );


        }


    });





    if(name === "" || phones.length===0){


        alert(
            "تأكد من البيانات"
        );


        return;


    }




    customers[currentEditIndex]
    .name =
    name;



    customers[currentEditIndex]
    .phones =
    phones;



    saveCustomers();



    alert(
        "تم تعديل البيانات بنجاح"
    );


    updateDashboard();


});


}
// =====================================
// Display All Customers
// =====================================


let customerTable =
document.getElementById(
"customerTable"
);



function displayCustomers(){


    if(!customerTable){

        return;

    }



    customerTable.innerHTML = "";



    if(customers.length === 0){


        customerTable.innerHTML = `

        <tr>

        <td colspan="6">

        لا يوجد عملاء

        </td>

        </tr>

        `;


        return;

    }





    customers.forEach((customer,index)=>{


        customerTable.innerHTML += `


        <tr>


        <td>
        ${index + 1}
        </td>


        <td>
        ${customer.name}
        </td>



        <td>
        ${customer.phones.length}
        </td>



        <td>

        ${customer.phones.join("<br>")}

        </td>



        <td>


        <button 
        class="edit-btn"
        onclick="goEdit(${index})">

        تعديل

        </button>


        </td>



        <td>


        <button
        class="delete-btn"
        onclick="deleteCustomer(${index})">

        حذف

        </button>


        </td>



        </tr>


        `;



    });


}





// =====================================
// Delete Customer
// =====================================


function deleteCustomer(index){


    let confirmDelete =
    confirm(
        "هل تريد حذف هذا الزبون؟"
    );



    if(confirmDelete){


        customers.splice(
            index,
            1
        );



        saveCustomers();



        displayCustomers();



        updateDashboard();



        alert(
            "تم حذف الزبون"
        );


    }


}





// =====================================
// Go To Edit Page
// =====================================


function goEdit(index){


    localStorage.setItem(
        "editCustomer",
        customers[index].name
    );



    window.location.href =
    "edit.html";


}





// =====================================
// Auto Fill Edit Search
// =====================================


let editSearch =
document.getElementById(
"editSearch"
);



if(editSearch){


let savedEdit =
localStorage.getItem(
"editCustomer"
);



if(savedEdit){


    editSearch.value =
    savedEdit;


    localStorage.removeItem(
        "editCustomer"
    );


}


}





// تشغيل عرض العملاء

displayCustomers();



// تحديث Dashboard

updateDashboard();
// =====================================
// Customer Problems System
// =====================================


// جلب المشاكل المحفوظة

let customerProblems = JSON.parse(
    localStorage.getItem("customerProblems")
) || [];


// العميل الذي تم البحث عنه

let selectedProblemCustomer = null;


// =====================================
// Save Problems
// =====================================

function saveProblems() {

    localStorage.setItem(
        "customerProblems",
        JSON.stringify(customerProblems)
    );

}


// =====================================
// Find Customer For Problem
// =====================================

let findProblemCustomer =
    document.getElementById("findProblemCustomer");


if (findProblemCustomer) {

    findProblemCustomer.addEventListener(
        "click",
        function () {

            let search =
                document
                .getElementById("problemCustomerSearch")
                .value
                .trim();


            if (search === "") {

                alert("اكتب اسم الزبون أولاً");

                return;

            }


            let customer =
                customers.find(
                    customer =>
                        customer.name.includes(search)
                );


            if (!customer) {

                alert("الزبون غير موجود");

                return;

            }


            selectedProblemCustomer = customer;


            document.getElementById(
                "problemCustomerInfo"
            ).style.display = "block";


            document.getElementById(
                "problemCustomerName"
            ).textContent =
                customer.name;


            document.getElementById(
                "problemCustomerLines"
            ).textContent =
                customer.phones.length;


            // إظهار أرقام العميل

            let phoneSelect =
                document.getElementById("problemPhone");


            phoneSelect.innerHTML = `
                <option value="">
                    اختر رقم الخط
                </option>
            `;


            customer.phones.forEach(
                phone => {

                    let option =
                        document.createElement("option");

                    option.value = phone;

                    option.textContent = phone;

                    phoneSelect.appendChild(option);

                }
            );


            document.getElementById(
                "problemForm"
            ).style.display = "block";


            displayCustomerProblems();

        }
    );

}


// =====================================
// Add New Problem
// =====================================

let problemForm =
    document.getElementById("problemForm");


if (problemForm) {

    problemForm.addEventListener(
        "submit",
        function (e) {

            e.preventDefault();


            if (!selectedProblemCustomer) {

                alert("ابحث عن الزبون أولاً");

                return;

            }


            let phone =
                document.getElementById(
                    "problemPhone"
                ).value;


            let type =
                document.getElementById(
                    "problemType"
                ).value;


            let notes =
                document.getElementById(
                    "problemNotes"
                ).value.trim();


            if (!phone || !type) {

                alert(
                    "اختر رقم الخط ونوع المشكلة"
                );

                return;

            }


            let newProblem = {

                id: Date.now(),

                customerId:
                    selectedProblemCustomer.id,

                customerName:
                    selectedProblemCustomer.name,

                phone: phone,

                type: type,

                notes: notes,

                date:
                    new Date().toLocaleString("ar-LY")

            };


            customerProblems.push(
                newProblem
            );


            saveProblems();


            alert(
                "تم تسجيل المشكلة بنجاح"
            );


            problemForm.reset();


            displayCustomerProblems();

        }
    );

}


// =====================================
// Display Customer Problems
// =====================================

function displayCustomerProblems() {

    let history =
        document.getElementById(
            "problemHistory"
        );


    if (!history) {

        return;

    }


    if (!selectedProblemCustomer) {

        history.innerHTML = `

            <div class="empty">

                ابحث عن زبون لعرض المشاكل

            </div>

        `;

        return;

    }


    let problems =
        customerProblems.filter(
            problem =>
                problem.customerId ===
                selectedProblemCustomer.id
        );


    if (problems.length === 0) {

        history.innerHTML = `

            <div class="empty">

                لا توجد مشاكل مسجلة لهذا الزبون

            </div>

        `;

        return;

    }


    history.innerHTML = "";


    problems.forEach(problem => {

        history.innerHTML += `

            <div class="problem-item">

                <h3>
                    ${problem.type}
                </h3>

                <p>
                    <strong>الزبون:</strong>
                    ${problem.customerName}
                </p>

                <p>
                    <strong>رقم الخط:</strong>
                    ${problem.phone}
                </p>

                <p>
                    <strong>الملاحظات:</strong>
                    ${problem.notes || "لا توجد ملاحظات"}
                </p>

                <p class="problem-date">
                    تاريخ التسجيل:
                    ${problem.date}
                </p>

                <span class="problem-status">
                    مشكلة مسجلة
                </span>

                <br><br>

                <button
                    type="button"
                    class="delete-btn"
                    onclick="deleteProblem(${problem.id})">

                    حذف المشكلة

                </button>

            </div>

        `;

    });

}


// =====================================
// Delete Problem
// =====================================

function deleteProblem(id) {

    let confirmDelete =
        confirm(
            "هل تريد حذف سجل المشكلة؟"
        );


    if (!confirmDelete) {

        return;

    }


    customerProblems =
        customerProblems.filter(
            problem =>
                problem.id !== id
        );


    saveProblems();


    displayCustomerProblems();


    alert(
        "تم حذف المشكلة"
    );

}


// =====================================
// Clear Problem Form
// =====================================

let clearProblemForm =
    document.getElementById(
        "clearProblemForm"
    );


if (clearProblemForm) {

    clearProblemForm.addEventListener(
        "click",
        function () {

            document
                .getElementById("problemForm")
                .reset();

        }
    );

}
// =====================================
// Settings Page
// Backup & Restore
// =====================================


// عناصر صفحة الإعدادات

let exportBackup =
    document.getElementById("exportBackup");

let importBackup =
    document.getElementById("importBackup");

let deleteAllData =
    document.getElementById("deleteAllData");



// =====================================
// Settings Statistics
// =====================================

function updateSettingsStatistics() {

    let customerCount =
        document.getElementById(
            "settingsCustomerCount"
        );

    let lineCount =
        document.getElementById(
            "settingsLineCount"
        );

    let problemCount =
        document.getElementById(
            "settingsProblemCount"
        );


    // عدد العملاء

    if (customerCount) {

        customerCount.textContent =
            customers.length;

    }


    // عدد الخطوط

    let totalLines = 0;

    customers.forEach(function(customer) {

        totalLines += customer.phones.length;

    });


    if (lineCount) {

        lineCount.textContent =
            totalLines;

    }


    // عدد المشاكل

    if (problemCount) {

        problemCount.textContent =
            customerProblems.length;

    }
    
}



// تشغيل الإحصائيات

updateSettingsStatistics();



// =====================================
// Export Backup
// =====================================

if (exportBackup) {

    exportBackup.addEventListener(
        "click",
        function() {


            let backupData = {

                systemName:
                    "Customer Management System",

                version:
                    "1.0",

                backupDate:
                    new Date().toISOString(),

                customers:
                    customers,

                customerProblems:
                    customerProblems

            };


            // تحويل البيانات إلى JSON

            let jsonData =
                JSON.stringify(
                    backupData,
                    null,
                    4
                );


            // إنشاء الملف

            let file =
                new Blob(
                    [jsonData],
                    {
                        type:
                            "application/json"
                    }
                );


            // إنشاء رابط مؤقت

            let url =
                URL.createObjectURL(file);


            // إنشاء رابط التحميل

            let link =
                document.createElement("a");


            link.href = url;


            link.download =
                "customer-system-backup-" +
                new Date()
                    .toISOString()
                    .slice(0, 10) +
                ".json";


            document.body.appendChild(link);


            link.click();


            document.body.removeChild(link);


            URL.revokeObjectURL(url);


            alert(
                "تم إنشاء النسخة الاحتياطية بنجاح"
            );

        }
    );

}



// =====================================
// Import Backup
// =====================================

if (importBackup) {

    importBackup.addEventListener(
        "change",
        function(event) {


            let file =
                event.target.files[0];


            if (!file) {

                return;

            }


            // التأكد أن الملف JSON

            if (
                file.type !==
                "application/json" &&
                !file.name.endsWith(".json")
            ) {

                alert(
                    "يرجى اختيار ملف نسخة احتياطية صحيح"
                );

                return;

            }


            let reader =
                new FileReader();


            reader.onload =
                function(e) {


                    try {


                        let backup =
                            JSON.parse(
                                e.target.result
                            );


                        // التأكد من وجود البيانات

                        if (
                            !backup.customers ||
                            !Array.isArray(
                                backup.customers
                            )
                        ) {

                            alert(
                                "ملف النسخة الاحتياطية غير صحيح"
                            );

                            return;

                        }


                        let confirmRestore =
                            confirm(
                                "استرجاع النسخة الاحتياطية سيستبدل البيانات الحالية. هل تريد المتابعة؟"
                            );


                        if (!confirmRestore) {

                            return;

                        }


                        // استرجاع العملاء

                        customers =
                            backup.customers;


                        saveCustomers();


                        // استرجاع المشاكل

                        if (
    Array.isArray(
        backup.customerProblems
    )
) {
    customerProblems =
        backup.customerProblems;
} else {
    customerProblems = [];
}

                        // تحديث الإحصائيات

                        updateDashboard();

                        updateSettingsStatistics();


                        alert(
                            "تم استرجاع البيانات بنجاح"
                        );


                        // إعادة تحميل الصفحة

                        location.reload();


                    } catch (error) {


                        alert(
                            "حدث خطأ أثناء قراءة النسخة الاحتياطية"
                        );


                        console.error(error);

                    }

                };


            reader.readAsText(file);


        }
    );

}



// =====================================
// Delete All Data
// =====================================

if (deleteAllData) {

    deleteAllData.addEventListener(
        "click",
        function() {


            let firstConfirm =
                confirm(
                    "تحذير! سيتم حذف جميع العملاء والخطوط والمشاكل. هل أنت متأكد؟"
                );


            if (!firstConfirm) {

                return;

            }


            let secondConfirm =
                confirm(
                    "هذا الإجراء لا يمكن التراجع عنه. تأكد أنك أخذت نسخة احتياطية. هل تريد الحذف؟"
                );


            if (!secondConfirm) {

                return;

            }


            // حذف العملاء

            customers = [];


            // حذف المشاكل

            customerProblems = [];


            // تحديث التخزين

            saveCustomers();

            saveProblems();


            // تحديث الصفحة

            updateDashboard();

            updateSettingsStatistics();


            alert(
                "تم حذف جميع البيانات"
            );


        }
    );

}
// =========================
// COPY PHONE NUMBER
// =========================

function copyPhone(phone) {

    navigator.clipboard.writeText(phone)
        .then(function () {

            alert("تم نسخ الرقم: " + phone);

        })
        .catch(function () {

            alert("تعذر نسخ الرقم");

        });

}
// Mobile Menu
const menuBtn = document.getElementById("menuBtn");
const mainNav = document.getElementById("mainNav");

if (menuBtn && mainNav) {
    menuBtn.addEventListener("click", function () {
        mainNav.classList.toggle("active");
    });
}
export interface CriminalCodeSection {
  sectionNumber: number;
  title: string;
  body: string[];
  classification?: 'Minor' | 'Minor to Serious' | 'Serious' | 'Serious to Grave' | 'Grave';
  penalty?: string;
}

export interface CriminalCodeTitle {
  titleCode: string;
  titleName: string;
  sections: CriminalCodeSection[];
}

export interface CriminalCodeBook {
  bookNumber: string;
  bookName: string;
  titles: CriminalCodeTitle[];
}

export const CRIMINAL_CODE_PREAMBLE = {
  heading: 'CRIMINAL CODE OF PRRP',
  subtitle: 'Proposed Penal Code of the Republic of PRRP',
  longTitle:
    'AN ACT DEFINING CRIMINAL OFFENSES, CLASSIFYING VIOLATIONS AGAINST THE REPUBLIC OF PRRP, ESTABLISHING AUTHORIZED PENALTIES, AND PROVIDING FOR THE PROTECTION OF PUBLIC ORDER, GOVERNMENT INSTITUTIONS, INDIVIDUAL RIGHTS, AND THE ADMINISTRATION OF JUSTICE.',
};

export const CRIMINAL_CODE_BOOKS: CriminalCodeBook[] = [
  {
    bookNumber: 'BOOK I',
    bookName: 'GENERAL PROVISIONS',
    titles: [
      {
        titleCode: 'TITLE I',
        titleName: 'GENERAL PRINCIPLES',
        sections: [
          {
            sectionNumber: 1,
            title: 'Short Title.',
            body: ['This Act shall be known as the PRRP Criminal Code.'],
          },
          {
            sectionNumber: 2,
            title: 'Purpose.',
            body: [
              'This Code establishes the criminal offenses recognized by the Republic of PRRP and provides a uniform framework for determining criminal liability and imposing authorized penalties.',
            ],
          },
          {
            sectionNumber: 3,
            title: 'Scope.',
            body: [
              'This Code shall apply to all persons subject to the laws and jurisdiction of the Republic of PRRP.',
            ],
          },
          {
            sectionNumber: 4,
            title: 'Principle of Legality.',
            body: [
              'No person shall be punished for an act or omission that was not defined as an offense under an applicable law at the time it was committed.',
            ],
          },
          {
            sectionNumber: 5,
            title: 'Presumption of Innocence.',
            body: [
              'Every accused person shall be presumed innocent until proven guilty beyond reasonable doubt before a competent court.',
            ],
          },
          {
            sectionNumber: 6,
            title: 'Individual Criminal Responsibility.',
            body: [
              "Criminal responsibility shall be based on the person's own participation, conduct, and legally established intent or negligence, as required by the offense.",
            ],
          },
          {
            sectionNumber: 7,
            title: 'Prohibition Against Double Jeopardy.',
            body: [
              'No person shall be prosecuted or punished twice for the same offense after a valid final judgment, subject to applicable PRRP law.',
            ],
          },
          {
            sectionNumber: 8,
            title: 'Fair and Proportionate Penalties.',
            body: [
              'Penalties shall be imposed only when authorized by law and shall be proportionate to the seriousness of the offense.',
            ],
          },
        ],
      },
      {
        titleCode: 'TITLE II',
        titleName: 'CLASSIFICATION OF OFFENSES',
        sections: [
          {
            sectionNumber: 9,
            title: 'Classification.',
            body: [
              'Offenses under this Code shall be classified as follows:',
              '1. Minor Offenses — violations involving limited harm or disruption.',
              '2. Serious Offenses — violations involving substantial harm, abuse of authority, or significant interference with public order.',
              '3. Grave Offenses — violations involving severe harm, major institutional threats, or serious violations of public trust.',
            ],
          },
          {
            sectionNumber: 10,
            title: 'Attempted Offenses.',
            body: [
              'A person who intentionally takes substantial steps toward committing an offense but fails to complete it may be held liable for an attempt when the applicable offense and law recognize attempt liability.',
            ],
          },
          {
            sectionNumber: 11,
            title: 'Conspiracy.',
            body: [
              'An agreement between two or more persons to commit an offense may constitute conspiracy only when expressly recognized as punishable under this Code.',
            ],
          },
          {
            sectionNumber: 12,
            title: 'Participation.',
            body: [
              'A person who knowingly assists, directs, facilitates, or participates in an offense may be held liable according to the extent of their legally established involvement.',
            ],
          },
          {
            sectionNumber: 13,
            title: 'Aggravating Circumstances.',
            body: [
              'The following may increase the seriousness of an offense when relevant and legally established:',
              '1. Abuse of public office;',
              '2. Repeated commission of the same offense;',
              '3. Use of official authority to facilitate the offense;',
              '4. Coordinated commission by multiple persons;',
              '5. Deliberate targeting of protected persons or institutions; and',
              '6. Intentional obstruction of an investigation or judicial proceeding.',
            ],
          },
          {
            sectionNumber: 14,
            title: 'Mitigating Circumstances.',
            body: [
              'The following may reduce the appropriate penalty when supported by the record:',
              '1. Voluntary cooperation;',
              '2. Admission of responsibility;',
              '3. First-time commission;',
              '4. Demonstrated remorse;',
              '5. Minor participation; and',
              '6. Other circumstances recognized by the court.',
            ],
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK II',
    bookName: 'OFFENSES AGAINST PUBLIC ORDER AND SAFETY',
    titles: [
      {
        titleCode: 'TITLE III',
        titleName: 'DISORDERLY CONDUCT',
        sections: [
          {
            sectionNumber: 15,
            title: 'Disorderly Conduct.',
            body: [
              'Any person who intentionally engages in disruptive conduct that substantially interferes with public order or lawful government operations may be charged with disorderly conduct.',
            ],
            classification: 'Minor',
            penalty: 'Warning, temporary restriction, or suspension of up to 24 hours.',
          },
          {
            sectionNumber: 16,
            title: 'Harassment.',
            body: [
              'Any person who repeatedly engages in targeted intimidation, threats, or abusive conduct intended to distress or intimidate another person may be charged with harassment.',
            ],
            classification: 'Minor to Serious',
            penalty:
              'Warning, restriction, suspension of up to 48 hours, or another proportionate sanction authorized by law.',
          },
          {
            sectionNumber: 17,
            title: 'Threats.',
            body: [
              'Any person who knowingly communicates a credible threat of unlawful harm against another person or a government institution may be charged with making threats.',
            ],
            classification: 'Serious',
            penalty: 'Suspension of up to 72 hours or removal from a government role, where applicable.',
          },
          {
            sectionNumber: 18,
            title: 'Unlawful Interference with Government Operations.',
            body: [
              'Any person who intentionally disrupts or obstructs a lawful government operation without authorization may be charged under this Section.',
            ],
            classification: 'Serious',
            penalty: 'Suspension of up to 72 hours or removal from an assigned government position.',
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK III',
    bookName: 'OFFENSES AGAINST GOVERNMENT AUTHORITY',
    titles: [
      {
        titleCode: 'TITLE IV',
        titleName: 'ABUSE OF PUBLIC OFFICE',
        sections: [
          {
            sectionNumber: 19,
            title: 'Abuse of Authority.',
            body: [
              'Any public official who knowingly uses official powers for an unauthorized personal, political, retaliatory, or improper purpose shall be guilty of abuse of authority.',
            ],
            classification: 'Serious',
            penalty:
              'Removal from office, suspension, or disqualification from public service for a period determined by the competent authority.',
          },
          {
            sectionNumber: 20,
            title: 'Neglect of Official Duty.',
            body: [
              'Any public official who willfully and unjustifiably refuses or fails to perform a material duty imposed by law or official regulation may be charged with neglect of official duty.',
            ],
            classification: 'Minor to Serious',
            penalty: 'Warning, suspension, removal from office, or disqualification where authorized.',
          },
          {
            sectionNumber: 21,
            title: 'Unauthorized Exercise of Authority.',
            body: [
              'Any person who knowingly exercises governmental powers or represents themselves as holding an official position without lawful appointment or authorization may be charged under this Section.',
            ],
            classification: 'Serious',
            penalty: 'Suspension, removal of unauthorized privileges, or disqualification from government service.',
          },
          {
            sectionNumber: 22,
            title: 'Misuse of Government Resources.',
            body: [
              'Any public official who knowingly uses government property, accounts, communication channels, or institutional resources for unauthorized personal or improper purposes may be charged under this Section.',
            ],
            classification: 'Serious',
            penalty: 'Suspension, removal from office, or restitution where applicable.',
          },
        ],
      },
      {
        titleCode: 'TITLE V',
        titleName: 'CORRUPTION AND OFFICIAL MISCONDUCT',
        sections: [
          {
            sectionNumber: 23,
            title: 'Bribery.',
            body: [
              'Any public official who knowingly requests, receives, offers, or accepts an improper benefit in exchange for performing or refusing to perform an official act shall be guilty of bribery.',
            ],
            classification: 'Grave',
            penalty: 'Removal from office and disqualification from public service.',
          },
          {
            sectionNumber: 24,
            title: 'Extortion.',
            body: [
              'Any person who unlawfully demands money, property, privileges, or other benefits through threats, intimidation, or misuse of authority shall be guilty of extortion.',
            ],
            classification: 'Grave',
            penalty: 'Suspension, removal from office if applicable, and other penalties authorized by law.',
          },
          {
            sectionNumber: 25,
            title: 'Falsification of Official Records.',
            body: [
              'Any person who knowingly creates, alters, destroys, or submits materially false official records with intent to deceive or obtain an improper advantage shall be guilty of falsification of official records.',
            ],
            classification: 'Serious to Grave',
            penalty: 'Suspension, removal from office, or disqualification from public service.',
          },
          {
            sectionNumber: 26,
            title: 'Disclosure of Protected Government Information.',
            body: [
              'Any person who knowingly discloses protected government information without authorization, causing or intending substantial harm to lawful government operations, shall be guilty of unauthorized disclosure.',
            ],
            classification: 'Serious',
            penalty: 'Suspension, removal from office, or access restriction.',
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK IV',
    bookName: 'OFFENSES AGAINST THE ADMINISTRATION OF JUSTICE',
    titles: [
      {
        titleCode: 'TITLE VI',
        titleName: 'OBSTRUCTION AND INTERFERENCE',
        sections: [
          {
            sectionNumber: 27,
            title: 'Obstruction of Justice.',
            body: [
              'Any person who knowingly interferes with a lawful investigation, prosecution, or judicial proceeding through intimidation, destruction of evidence, or other unlawful conduct shall be guilty of obstruction of justice.',
            ],
            classification: 'Serious',
            penalty: 'Suspension of up to 72 hours or disqualification from relevant government functions.',
          },
          {
            sectionNumber: 28,
            title: 'Evidence Tampering.',
            body: [
              'Any person who knowingly alters, destroys, conceals, or fabricates evidence with intent to influence an investigation or judicial proceeding shall be guilty of evidence tampering.',
            ],
            classification: 'Grave',
            penalty: 'Suspension, removal from office if applicable, or disqualification from government service.',
          },
          {
            sectionNumber: 29,
            title: 'Witness Intimidation.',
            body: [
              'Any person who threatens, coerces, harasses, or improperly influences a witness to alter or withhold testimony shall be guilty of witness intimidation.',
            ],
            classification: 'Grave',
            penalty: 'Suspension, removal from office if applicable, or other lawful sanctions.',
          },
          {
            sectionNumber: 30,
            title: 'False Testimony.',
            body: [
              'Any person who knowingly provides materially false testimony under a formal judicial proceeding may be charged with false testimony.',
            ],
            classification: 'Serious',
            penalty: 'Suspension or other proportionate sanctions authorized by law.',
          },
          {
            sectionNumber: 31,
            title: 'Contempt-Related Misconduct.',
            body: [
              'Conduct constituting contempt of court shall be addressed under the PRRP Rules of Court and applicable judicial authority. Criminal liability shall arise only where a separate offense under this Code is established.',
            ],
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK V',
    bookName: 'OFFENSES AGAINST PERSONS AND PROPERTY',
    titles: [
      {
        titleCode: 'TITLE VII',
        titleName: 'OFFENSES AGAINST PERSONS',
        sections: [
          {
            sectionNumber: 32,
            title: 'Assault.',
            body: [
              'Any person who intentionally uses or attempts to use unlawful force against another person within the recognized PRRP roleplay environment may be charged with assault.',
            ],
            classification: 'Serious',
            penalty: 'Suspension of up to 72 hours or another proportionate sanction.',
          },
          {
            sectionNumber: 33,
            title: 'Unlawful Restraint.',
            body: [
              "Any person who knowingly confines, detains, or restricts another person's movement without lawful authority may be charged with unlawful restraint.",
            ],
            classification: 'Serious',
            penalty: 'Suspension or removal from an enforcement role where applicable.',
          },
          {
            sectionNumber: 34,
            title: 'Targeted Harassment.',
            body: [
              "Any person who engages in persistent, targeted harassment through PRRP-authorized platforms may be charged under this Section when the conduct substantially affects another person's participation or safety.",
            ],
            classification: 'Minor to Serious',
            penalty: 'Warning, communication restriction, or suspension.',
          },
        ],
      },
      {
        titleCode: 'TITLE VIII',
        titleName: 'OFFENSES AGAINST PROPERTY',
        sections: [
          {
            sectionNumber: 35,
            title: 'Theft.',
            body: [
              "Any person who knowingly takes or appropriates another person's recognized PRRP property or assets without authorization and with intent to deprive the rightful holder may be guilty of theft.",
            ],
            classification: 'Serious',
            penalty: 'Restitution, suspension, or other proportionate sanctions.',
          },
          {
            sectionNumber: 36,
            title: 'Fraud.',
            body: [
              'Any person who knowingly uses deception or misrepresentation to obtain an unauthorized benefit or cause another person to suffer a loss may be guilty of fraud.',
            ],
            classification: 'Serious to Grave',
            penalty: 'Restitution, suspension, removal from office where applicable, or disqualification.',
          },
          {
            sectionNumber: 37,
            title: 'Unauthorized Access.',
            body: [
              'Any person who knowingly accesses restricted government accounts, records, channels, or systems without authorization may be charged under this Section.',
            ],
            classification: 'Serious',
            penalty: 'Access revocation, suspension, or disqualification from relevant government functions.',
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK VI',
    bookName: 'OFFENSES INVOLVING LAW ENFORCEMENT',
    titles: [
      {
        titleCode: 'TITLE IX',
        titleName: 'MISCONDUCT BY LAW ENFORCEMENT PERSONNEL',
        sections: [
          {
            sectionNumber: 38,
            title: 'Unlawful Arrest.',
            body: [
              'Any law enforcement officer who knowingly conducts an arrest without lawful grounds or authority may be charged under this Section.',
            ],
            classification: 'Serious',
            penalty: 'Suspension, removal from law enforcement service, or disqualification.',
          },
          {
            sectionNumber: 39,
            title: 'Excessive Use of Force.',
            body: [
              'Any law enforcement officer who knowingly uses force beyond what is authorized and reasonably necessary under applicable PRRP regulations may be charged under this Section.',
            ],
            classification: 'Serious to Grave',
            penalty: 'Suspension, removal from service, or disqualification.',
          },
          {
            sectionNumber: 40,
            title: 'Abuse of Custodial Authority.',
            body: [
              'Any officer who threatens, mistreats, coerces, or unlawfully punishes a person under their custody shall be guilty of abuse of custodial authority.',
            ],
            classification: 'Grave',
            penalty: 'Removal from service and disqualification from custodial duties.',
          },
          {
            sectionNumber: 41,
            title: 'Negligent Handling of Evidence.',
            body: [
              'Any officer who recklessly fails to preserve or properly document material evidence, resulting in substantial prejudice to an investigation or proceeding, may be charged under this Section.',
            ],
            classification: 'Minor to Serious',
            penalty: 'Warning, suspension, or removal from evidence-handling duties.',
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK VII',
    bookName: 'OFFENSES INVOLVING DIGITAL PLATFORMS',
    titles: [
      {
        titleCode: 'TITLE X',
        titleName: 'DIGITAL AND PLATFORM-RELATED OFFENSES',
        sections: [
          {
            sectionNumber: 42,
            title: 'Unauthorized Use of Official Accounts.',
            body: [
              'Any person who knowingly uses an official PRRP account or identity without authorization may be charged under this Section.',
            ],
            classification: 'Serious',
            penalty: 'Account access revocation, suspension, or removal from official duties.',
          },
          {
            sectionNumber: 43,
            title: 'Impersonation of Government Officials.',
            body: [
              'Any person who knowingly impersonates a government official or agency for the purpose of deception, unauthorized access, or improper advantage shall be guilty of official impersonation.',
            ],
            classification: 'Serious',
            penalty: 'Suspension, removal of unauthorized privileges, or disqualification from public service.',
          },
          {
            sectionNumber: 44,
            title: 'Manipulation of Official Records.',
            body: [
              'Any person who knowingly manipulates digital case files, official logs, government records, or judicial documents with intent to deceive shall be guilty of digital record manipulation.',
            ],
            classification: 'Grave',
            penalty: 'Suspension, removal from office if applicable, and disqualification from relevant government functions.',
          },
          {
            sectionNumber: 45,
            title: 'Unauthorized Disclosure of Case Information.',
            body: [
              'Any person who knowingly discloses protected case information in violation of a lawful confidentiality order may be charged under this Section.',
            ],
            classification: 'Serious',
            penalty: 'Suspension, access revocation, or removal from the relevant role.',
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK VIII',
    bookName: 'CRIMINAL LIABILITY AND PENALTIES',
    titles: [
      {
        titleCode: 'TITLE XI',
        titleName: 'FORMS OF CRIMINAL LIABILITY',
        sections: [
          {
            sectionNumber: 46,
            title: 'Principal Offender.',
            body: [
              'A person who directly commits an offense or intentionally directs its commission may be treated as a principal offender.',
            ],
          },
          {
            sectionNumber: 47,
            title: 'Accomplice.',
            body: [
              'A person who knowingly and intentionally assists in the commission of an offense may be held liable as an accomplice when recognized by applicable law.',
            ],
          },
          {
            sectionNumber: 48,
            title: 'Accessory Liability.',
            body: [
              'A person who knowingly assists an offender after the commission of an offense may be held liable only when accessory liability is expressly recognized by law.',
            ],
          },
          {
            sectionNumber: 49,
            title: 'Absence of Criminal Intent.',
            body: [
              "Criminal intent shall not be presumed merely from a person's official position, association, presence, or relationship with an accused person.",
            ],
          },
        ],
      },
      {
        titleCode: 'TITLE XII',
        titleName: 'AUTHORIZED PENALTIES',
        sections: [
          {
            sectionNumber: 50,
            title: 'Available Penalties.',
            body: [
              'Subject to the PRRP Constitution and applicable regulations, the following penalties may be imposed:',
              '1. Formal warning;',
              '2. Written reprimand;',
              '3. Temporary restriction of privileges;',
              '4. Suspension from PRRP participation;',
              '5. Removal from an official government position;',
              '6. Disqualification from public service;',
              '7. Restitution or restoration of recognized property or privileges; and',
              '8. Other proportionate sanctions expressly authorized by law.',
            ],
          },
          {
            sectionNumber: 51,
            title: 'Limits on Penalties.',
            body: [
              'No penalty shall be imposed without a lawful basis, fair proceedings, and an opportunity for the accused to be heard.',
            ],
          },
          {
            sectionNumber: 52,
            title: 'Penalty Guidelines.',
            body: [
              'The court shall consider:',
              '1. The seriousness of the offense;',
              '2. The extent of harm caused;',
              "3. The offender's participation;",
              '4. Aggravating and mitigating circumstances;',
              '5. Prior relevant final findings; and',
              '6. The need for proportionate and consistent enforcement.',
            ],
          },
          {
            sectionNumber: 53,
            title: 'No Automatic Guilt.',
            body: [
              'An arrest, accusation, investigative report, or administrative finding shall not automatically establish criminal guilt.',
            ],
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK IX',
    bookName: 'ADMINISTRATION AND ENFORCEMENT',
    titles: [
      {
        titleCode: 'TITLE XIII',
        titleName: 'ENFORCEMENT AUTHORITY',
        sections: [
          {
            sectionNumber: 54,
            title: 'Investigative Authority.',
            body: [
              'The NBI and other authorized law enforcement agencies may investigate suspected violations of this Code.',
            ],
          },
          {
            sectionNumber: 55,
            title: 'Prosecutorial Authority.',
            body: [
              'The Department of Justice shall exercise prosecutorial authority through its authorized prosecutors.',
            ],
          },
          {
            sectionNumber: 56,
            title: 'Judicial Authority.',
            body: [
              'The Judiciary shall have exclusive authority to determine criminal guilt and impose criminal penalties, subject to the PRRP Constitution and applicable law.',
            ],
          },
          {
            sectionNumber: 57,
            title: 'Administrative Proceedings.',
            body: [
              'Administrative discipline of public officials may proceed separately from criminal proceedings when authorized by applicable rules. Administrative liability shall not automatically establish criminal guilt.',
            ],
          },
          {
            sectionNumber: 58,
            title: 'Cooperation Between Institutions.',
            body: [
              'Government institutions shall cooperate in lawful investigations and proceedings while respecting institutional independence and individual rights.',
            ],
          },
        ],
      },
    ],
  },
  {
    bookNumber: 'BOOK X',
    bookName: 'FINAL PROVISIONS',
    titles: [
      {
        titleCode: 'FINAL',
        titleName: 'INTERPRETATION AND EFFECTIVITY',
        sections: [
          {
            sectionNumber: 59,
            title: 'Interpretation.',
            body: [
              'This Code shall be interpreted consistently with the PRRP Constitution, the Judicial Organization Act, the Rules of Court, the Rules of Evidence, and the Criminal Procedure Code.',
            ],
          },
          {
            sectionNumber: 60,
            title: 'Separability Clause.',
            body: [
              'If any provision of this Code is declared invalid, the remaining provisions shall remain effective to the extent permitted by law.',
            ],
          },
          {
            sectionNumber: 61,
            title: 'Repealing Clause.',
            body: [
              'All laws, orders, and regulations inconsistent with this Code are repealed or modified accordingly, subject to superior legal authority.',
            ],
          },
          {
            sectionNumber: 62,
            title: 'Effectivity.',
            body: [
              'This Code shall take effect upon lawful enactment, approval, and official publication or announcement in accordance with the PRRP Constitution.',
            ],
          },
        ],
      },
    ],
  },
];

export const ALL_CRIMINAL_CODE_SECTIONS = CRIMINAL_CODE_BOOKS.flatMap((book) =>
  book.titles.flatMap((title) =>
    title.sections.map((section) => ({
      ...section,
      bookNumber: book.bookNumber,
      bookName: book.bookName,
      titleCode: title.titleCode,
      titleName: title.titleName,
    }))
  )
);
